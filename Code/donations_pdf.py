"""Donations report -> formatted A4 PDF.  Usage: python donations_pdf.py [input.xlsx] [output.pdf]
Requires: pip install reportlab openpyxl"""
import sys
from datetime import datetime
from openpyxl import load_workbook
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from reportlab.pdfgen import canvas
from reportlab.platypus import BaseDocTemplate, PageTemplate, Frame, Table, TableStyle, Paragraph, Spacer, KeepTogether

SRC = sys.argv[1] if len(sys.argv) > 1 else "donations_report_2026-12-15.xlsx"
OUT = sys.argv[2] if len(sys.argv) > 2 else "donations_report_formatted.pdf"

TEMPLE, PLACE, TITLE = "ARULMIGU MANAKULA VINAYAGAR DEVASTHANAM", "Puducherry", "DONATIONS REPORT"
MAROON, GOLD = colors.HexColor("#7B1E1E"), colors.HexColor("#C9A227")
CREAM, ZEBRA, GRID = colors.HexColor("#FFF8E7"), colors.HexColor("#FBF1D9"), colors.HexColor("#D9C48A")
GREEN, RED, AMBER = "#1B6E2D", "#A11D1D", "#8A5A00"
W, H = A4
ML = 14 * mm
HEADER_H = 40 * mm
GENERATED = datetime.now().strftime("%B %d, %Y")

# ---- data: Reference, Date, Amount, Status, User, Phone ----
ws = load_workbook(SRC).active
hdr = [c.value for c in ws[1]]
ix = {h: i for i, h in enumerate(hdr)}
data = []
for r in ws.iter_rows(min_row=2, values_only=True):
    if not r[0]: continue
    d = str(r[ix["Donation Timestamp (IST)"]]).split(",")[0].strip()
    data.append([r[ix["Reference"]], d, r[ix["Amount (INR)"]],
                 str(r[ix["Status"]]).lower(), r[ix["Donor Name"]], r[ix["Phone"]] or "-"])

# ---- page chrome (header, border, footer) drawn on every page ----
class Numbered(canvas.Canvas):
    def __init__(self, *a, **k):
        super().__init__(*a, **k); self._pages = []
    def showPage(self):
        self._pages.append(dict(self.__dict__)); self._startPage()
    def save(self):
        total = len(self._pages)
        for st in self._pages:
            self.__dict__.update(st); self.chrome(total); super().showPage()
        super().save()
    def chrome(self, total):
        # border
        self.setStrokeColor(MAROON); self.setLineWidth(1.6); self.rect(7*mm, 7*mm, W-14*mm, H-14*mm)
        self.setStrokeColor(GOLD); self.setLineWidth(0.6); self.rect(8.8*mm, 8.8*mm, W-17.6*mm, H-17.6*mm)
        # header band
        top = H - 8.8*mm
        self.setFillColor(MAROON); self.rect(8.8*mm, top-24*mm, W-17.6*mm, 24*mm, stroke=0, fill=1)
        self.setFillColor(colors.white); self.setFont("Times-Bold", 17)
        self.drawCentredString(W/2, top-11*mm, TEMPLE)
        self.setFillColor(colors.HexColor("#F5DEB3")); self.setFont("Helvetica", 9.5)
        self.drawCentredString(W/2, top-17.5*mm, PLACE)
        self.setFillColor(GOLD); self.rect(8.8*mm, top-24*mm-9*mm, W-17.6*mm, 9*mm, stroke=0, fill=1)
        self.setFillColor(MAROON); self.setFont("Helvetica-Bold", 12)
        self.drawCentredString(W/2, top-24*mm-6.3*mm, TITLE)
        self.setFillColor(colors.HexColor("#555555")); self.setFont("Helvetica-Oblique", 8)
        self.drawRightString(W-ML, top-24*mm-13.5*mm, f"Generated on {GENERATED}")
        # footer
        self.setStrokeColor(GOLD); self.setLineWidth(0.8); self.line(ML, 16*mm, W-ML, 16*mm)
        self.setFillColor(colors.HexColor("#666666")); self.setFont("Helvetica-Oblique", 8)
        self.drawCentredString(W/2, 12*mm, "This is a computer generated report.")
        self.setFont("Helvetica", 8); self.drawRightString(W-ML, 12*mm, f"Page {self._pageNumber} of {total}")

# ---- table ----
cell = ParagraphStyle("c", fontName="Helvetica", fontSize=8, leading=10)
cellc = ParagraphStyle("cc", parent=cell, alignment=TA_CENTER)
cellr = ParagraphStyle("cr", parent=cell, alignment=TA_RIGHT)
head = ParagraphStyle("h", parent=cellc, fontName="Helvetica-Bold", textColor=colors.white, fontSize=8.5)
colour = {"confirmed": GREEN, "success": GREEN, "cancelled": RED}

rows = [[Paragraph(t, head) for t in ["Reference", "Date", "Amount", "Status", "User", "Phone"]]]
for ref, d, amt, st, user, ph in data:
    rows.append([Paragraph(ref, cell), Paragraph(d, cellc),
                 Paragraph(f"Rs {amt:,}", cellr),
                 Paragraph(f'<font color="{colour.get(st, AMBER)}"><b>{st.capitalize()}</b></font>', cellc),
                 Paragraph(user, cell), Paragraph(str(ph), cellc)])
cw = [34*mm, 28*mm, 24*mm, 24*mm, 44*mm, 28*mm]
t = Table(rows, colWidths=cw, repeatRows=1)
style = [("BACKGROUND", (0, 0), (-1, 0), MAROON), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
         ("GRID", (0, 0), (-1, -1), 0.4, GRID), ("TOPPADDING", (0, 0), (-1, -1), 4.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
         ("LINEBELOW", (0, 0), (-1, 0), 1.2, GOLD)]
for i in range(2, len(rows), 2): style.append(("BACKGROUND", (0, i), (-1, i), ZEBRA))
t.setStyle(TableStyle(style))

# ---- summary ----
ok = [d for d in data if d[3] == "success"]
summ = Table([["Total Donations", len(data)], ["Successful Donations", len(ok)],
              ["Cancelled Donations", sum(d[3] == "cancelled" for d in data)],
              ["Total Amount Received", f"Rs {sum(d[2] for d in ok):,}"]], colWidths=[48*mm, 32*mm], hAlign="RIGHT")
summ.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), CREAM), ("BOX", (0, 0), (-1, -1), 0.8, MAROON),
    ("INNERGRID", (0, 0), (-1, -1), 0.3, GRID), ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
    ("FONTNAME", (1, 0), (1, -1), "Helvetica-Bold"), ("TEXTCOLOR", (0, 0), (0, -1), MAROON),
    ("FONTSIZE", (0, 0), (-1, -1), 9), ("ALIGN", (1, 0), (1, -1), "RIGHT"),
    ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]))

doc = BaseDocTemplate(OUT, pagesize=A4, title=f"{TITLE.title()} - {TEMPLE.title()}", author=TEMPLE.title())
frame = Frame(ML, 20*mm, W-2*ML, H-8.8*mm-HEADER_H-20*mm-4*mm, leftPadding=0, rightPadding=0, topPadding=2*mm, bottomPadding=0)
doc.addPageTemplates([PageTemplate(id="p", frames=[frame])])
doc.build([t, Spacer(1, 8*mm), KeepTogether(summ)], canvasmaker=Numbered)
print("Saved", OUT)
