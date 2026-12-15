"""Bookings report -> formatted A4 Excel.  Usage: python bookings_excel.py [input.xlsx] [output.xlsx]"""
import sys
from datetime import datetime
from openpyxl import load_workbook, Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.formatting.rule import CellIsRule
from openpyxl.utils import get_column_letter

SRC = sys.argv[1] if len(sys.argv) > 1 else "bookings_report_2026-12-15.xlsx"
OUT = sys.argv[2] if len(sys.argv) > 2 else "bookings_report_formatted.xlsx"

TEMPLE = "ARULMIGU MANAKULA VINAYAGAR DEVASTHANAM"
PLACE = "Puducherry"
TITLE = "BOOKINGS REPORT"
FONT = "Arial"
MAROON, GOLD, CREAM, ZEBRA = "7B1E1E", "C9A227", "FFF8E7", "FBF1D9"

# ---- read source ----
src = load_workbook(SRC).active
rows = [r for r in src.iter_rows(min_row=2, values_only=True) if r[0]]
headers = [c.value for c in src[1]]
ncol = len(headers)
widths = [19, 22, 13, 11, 28, 10, 13, 13, 21, 13, 32]  # one per column

wb = Workbook()
ws = wb.active
ws.title = "Bookings"
ws.sheet_view.showGridLines = False

thin = Side(style="thin", color="D9C48A")
box = Border(left=thin, right=thin, top=thin, bottom=thin)
last = get_column_letter(ncol)

def band(row, text, size, bold, color, fill, height):
    ws.merge_cells(f"A{row}:{last}{row}")
    c = ws[f"A{row}"]
    c.value = text
    c.font = Font(name=FONT, size=size, bold=bold, color=color)
    c.fill = PatternFill("solid", fgColor=fill)
    c.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[row].height = height

band(1, TEMPLE, 20, True, "FFFFFF", MAROON, 34)
band(2, PLACE, 11, False, "F5DEB3", MAROON, 18)
band(3, TITLE, 15, True, MAROON, GOLD, 28)
ws.merge_cells(f"A4:{last}4")
ws["A4"] = f"Generated on {datetime.now().strftime('%B %d, %Y')}"
ws["A4"].font = Font(name=FONT, size=9, italic=True, color="555555")
ws["A4"].alignment = Alignment(horizontal="right", vertical="center")
ws.row_dimensions[4].height = 18
ws.row_dimensions[5].height = 6

# ---- header row ----
HR = 6
for i, h in enumerate(headers, 1):
    c = ws.cell(HR, i, h)
    c.font = Font(name=FONT, size=10, bold=True, color="FFFFFF")
    c.fill = PatternFill("solid", fgColor=MAROON)
    c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    c.border = box
    ws.column_dimensions[get_column_letter(i)].width = widths[i - 1]
ws.row_dimensions[HR].height = 30

# ---- data rows ----
centre = {"Seva Date", "Timing Slot", "Devotees", "Status", "Phone"}
for r, row in enumerate(rows, HR + 1):
    for i, (h, v) in enumerate(zip(headers, row), 1):
        if h == "Seva Date" and isinstance(v, str):
            v = datetime.strptime(v, "%Y-%m-%d")
        c = ws.cell(r, i, v if v not in (None, "") else "-")
        c.font = Font(name=FONT, size=9)
        c.border = box
        c.fill = PatternFill("solid", fgColor=ZEBRA if (r - HR) % 2 == 0 else "FFFFFF")
        c.alignment = Alignment(horizontal="center" if h in centre else ("right" if h.startswith("Amount") else "left"),
                                vertical="center", wrap_text=True)
        if h == "Seva Date": c.number_format = "DD MMM YYYY"
        if h.startswith("Amount"): c.number_format = '"Rs" #,##0'
        if h == "Phone": c.number_format = "@"
    ws.row_dimensions[r].height = 22
first, lastr = HR + 1, HR + len(rows)

# ---- status colours ----
si = headers.index("Status") + 1
sr = f"{get_column_letter(si)}{first}:{get_column_letter(si)}{lastr}"
for text, fg, bg in [("CONFIRMED", "1B6E2D", "D8F0DC"), ("CANCELLED", "A11D1D", "F8D7D7"), ("PENDING", "8A5A00", "FFE9B8")]:
    ws.conditional_formatting.add(sr, CellIsRule(operator="equal", formula=[f'"{text}"'],
        font=Font(name=FONT, bold=True, color=fg), fill=PatternFill("solid", bgColor=bg, fgColor=bg)))

# ---- summary (live formulas) ----
ai = headers.index("Amount (INR)") + 1
A = f"{get_column_letter(ai)}{first}:{get_column_letter(ai)}{lastr}"
S = sr
sumrow = lastr + 2
items = [("Total Bookings", f"=COUNTA(A{first}:A{lastr})", "0"),
         ("Confirmed Bookings", f'=COUNTIF({S},"CONFIRMED")', "0"),
         ("Cancelled Bookings", f'=COUNTIF({S},"CANCELLED")', "0"),
         ("Confirmed Amount", f'=SUMIF({S},"CONFIRMED",{A})', '"Rs" #,##0')]
for k, (label, formula, fmt) in enumerate(items):
    r = sumrow + k
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=2)
    l = ws.cell(r, 1, label); l.font = Font(name=FONT, size=10, bold=True, color=MAROON)
    l.fill = PatternFill("solid", fgColor=CREAM); l.alignment = Alignment(horizontal="left", indent=1)
    v = ws.cell(r, 3, formula); v.number_format = fmt
    v.font = Font(name=FONT, size=10, bold=True); v.alignment = Alignment(horizontal="right")
    v.fill = PatternFill("solid", fgColor=CREAM)
    for col in (1, 2, 3): ws.cell(r, col).border = box
    ws.row_dimensions[r].height = 20

# ---- footer line ----
fr = sumrow + len(items) + 1
ws.merge_cells(f"A{fr}:{last}{fr}")
ws[f"A{fr}"] = "This is a computer generated report."
ws[f"A{fr}"].font = Font(name=FONT, size=8, italic=True, color="666666")
ws[f"A{fr}"].alignment = Alignment(horizontal="center")
for col in range(1, ncol + 1):
    ws.cell(fr, col).border = Border(top=Side(style="medium", color=GOLD))

# ---- A4 print setup ----
ws.page_setup.paperSize = ws.PAPERSIZE_A4
ws.page_setup.orientation = "landscape"
ws.page_setup.fitToWidth = 1
ws.page_setup.fitToHeight = 0
ws.sheet_properties.pageSetUpPr.fitToPage = True
ws.print_area = f"A1:{last}{fr}"
ws.print_title_rows = f"{HR}:{HR}"
ws.print_options.horizontalCentered = True
ws.page_margins.left = ws.page_margins.right = 0.4
ws.page_margins.top = 0.5; ws.page_margins.bottom = 0.6
ws.oddFooter.center.text = "This is a computer generated report."
ws.oddFooter.center.size = 8
ws.oddFooter.right.text = "Page &P of &N"
ws.oddFooter.right.size = 8
ws.freeze_panes = f"A{HR + 1}"

wb.save(OUT)
print("Saved", OUT)
