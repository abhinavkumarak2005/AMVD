import io
import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from xml.sax.saxutils import escape

import pytz
from openpyxl import Workbook
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

TEMPLE_NAME = "ARULMIGU MANAKULA VINAYAGAR DEVASTHANAM"
TEMPLE_PLACE = "Puducherry"
REPORT_FOOTER_NOTE = "This is a computer generated report."

HEX_MAROON = "7B1E1E"
HEX_GOLD = "C9A227"
HEX_CREAM = "FFF8E7"
HEX_ZEBRA = "FBF1D9"
HEX_GRID = "D9C48A"
HEX_SUBTITLE = "F5DEB3"

EXCEL_FONT = "Arial"
IST_TZ = pytz.timezone("Asia/Kolkata")

STATUS_RULES: Dict[str, List[Tuple[str, str, str]]] = {
    "bookings": [
        ("CONFIRMED", "1B6E2D", "D8F0DC"),
        ("CANCELLED", "A11D1D", "F8D7D7"),
        ("PENDING", "8A5A00", "FFE9B8"),
        ("PENDING_PAYMENT", "8A5A00", "FFE9B8"),
    ],
    "donations": [
        ("SUCCESS", "1B6E2D", "D8F0DC"),
        ("CANCELLED", "A11D1D", "F8D7D7"),
        ("PENDING", "8A5A00", "FFE9B8"),
    ],
}

STATUS_PDF_COLORS: Dict[str, str] = {
    "CONFIRMED": "#1B6E2D",
    "SUCCESS": "#1B6E2D",
    "CANCELLED": "#A11D1D",
    "FAILED": "#A11D1D",
    "PENDING": "#8A5A00",
    "PENDING_PAYMENT": "#8A5A00",
}

EXCEL_SPECS: Dict[str, Dict[str, Any]] = {
    "bookings": {
        "sheet_name": "Bookings",
        "title": "BOOKINGS REPORT",
        "widths": [19, 22, 13, 11, 28, 10, 13, 13, 21, 13, 32],
        "centre_cols": {"Seva Date", "Timing Slot", "Devotees", "Status", "Phone"},
        "status_col_name": "Status",
        "amount_col_name": "Amount (INR)",
        "date_col_name": "Seva Date",
        "phone_col_name": "Phone",
        "summary": [
            ("Total Bookings", lambda f, l, s, a: f"=COUNTA(A{f}:A{l})", "0"),
            ("Confirmed Bookings", lambda f, l, s, a: f'=COUNTIF({s},"CONFIRMED")', "0"),
            ("Cancelled Bookings", lambda f, l, s, a: f'=COUNTIF({s},"CANCELLED")', "0"),
            ("Confirmed Amount", lambda f, l, s, a: f'=SUMIF({s},"CONFIRMED",{a})', '"Rs" #,##0'),
        ],
    },
    "donations": {
        "sheet_name": "Donations",
        "title": "DONATIONS REPORT",
        "widths": [18, 30, 14, 14, 22, 14, 32, 22],
        "centre_cols": {"Status", "Phone"},
        "status_col_name": "Status",
        "amount_col_name": "Amount (INR)",
        "date_col_name": None,
        "phone_col_name": "Phone",
        "summary": [
            ("Total Donations", lambda f, l, s, a: f"=COUNTA(A{f}:A{l})", "0"),
            ("Successful Donations", lambda f, l, s, a: f'=COUNTIF({s},"SUCCESS")', "0"),
            ("Cancelled Donations", lambda f, l, s, a: f'=COUNTIF({s},"CANCELLED")', "0"),
            ("Total Amount Received", lambda f, l, s, a: f'=SUMIF({s},"SUCCESS",{a})', '"Rs" #,##0'),
        ],
    },
}

PDF_SPECS: Dict[str, Dict[str, Any]] = {
    "bookings": {
        "title": "BOOKINGS REPORT",
        "col_widths": [34 * mm, 22 * mm, 36 * mm, 18 * mm, 20 * mm, 30 * mm, 22 * mm],
        "aligns": ["LEFT", "CENTER", "LEFT", "RIGHT", "CENTER", "LEFT", "CENTER"],
        "row_padding": 5.0,
        "confirmed_status": "CONFIRMED",
        "summary_labels": (
            "Total Bookings",
            "Confirmed Bookings",
            "Cancelled Bookings",
            "Confirmed Amount",
        ),
    },
    "donations": {
        "title": "DONATIONS REPORT",
        "col_widths": [34 * mm, 28 * mm, 24 * mm, 24 * mm, 44 * mm, 28 * mm],
        "aligns": ["LEFT", "CENTER", "RIGHT", "CENTER", "LEFT", "CENTER"],
        "row_padding": 4.5,
        "confirmed_status": "SUCCESS",
        "summary_labels": (
            "Total Donations",
            "Successful Donations",
            "Cancelled Donations",
            "Total Amount Received",
        ),
    },
}


def _now_ist() -> datetime:
    return datetime.now(IST_TZ)


def _format_generated_on(now_ist: Optional[datetime] = None) -> str:
    dt = now_ist or _now_ist()
    return f"Generated on {dt.strftime('%d %b %Y, %I:%M %p IST')}"


def _to_int_amount(val: Any) -> int:
    if val is None:
        return 0
    if isinstance(val, (int, float)):
        return int(round(val))
    cleaned = re.sub(r"[^\d.-]", "", str(val))
    try:
        return int(round(float(cleaned))) if cleaned else 0
    except ValueError:
        return 0


def _grid_border() -> Border:
    side = Side(style="thin", color=HEX_GRID)
    return Border(left=side, right=side, top=side, bottom=side)


def _apply_excel_banner(
    ws: Any, last_col_letter: str, title: str, generated_str: str
) -> None:
    ws.merge_cells(f"A1:{last_col_letter}1")
    ws["A1"] = TEMPLE_NAME
    ws["A1"].font = Font(name=EXCEL_FONT, size=20, bold=True, color="FFFFFF")
    ws["A1"].fill = PatternFill("solid", fgColor=HEX_MAROON)
    ws["A1"].alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 34

    ws.merge_cells(f"A2:{last_col_letter}2")
    ws["A2"] = TEMPLE_PLACE
    ws["A2"].font = Font(name=EXCEL_FONT, size=11, bold=False, color=HEX_SUBTITLE)
    ws["A2"].fill = PatternFill("solid", fgColor=HEX_MAROON)
    ws["A2"].alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[2].height = 18

    ws.merge_cells(f"A3:{last_col_letter}3")
    ws["A3"] = title
    ws["A3"].font = Font(name=EXCEL_FONT, size=15, bold=True, color=HEX_MAROON)
    ws["A3"].fill = PatternFill("solid", fgColor=HEX_GOLD)
    ws["A3"].alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[3].height = 28

    ws.merge_cells(f"A4:{last_col_letter}4")
    ws["A4"] = generated_str
    ws["A4"].font = Font(name=EXCEL_FONT, size=9, italic=True, color="555555")
    ws["A4"].alignment = Alignment(horizontal="right", vertical="center")
    ws.row_dimensions[4].height = 18

    ws.row_dimensions[5].height = 6


def _apply_excel_cell_value(
    cell: Any,
    header_name: str,
    raw_val: Any,
    spec: Dict[str, Any],
) -> None:
    centre_cols = spec["centre_cols"]
    amount_col = spec["amount_col_name"]
    date_col = spec["date_col_name"]
    phone_col = spec["phone_col_name"]

    if date_col and header_name == date_col:
        parsed_date = None
        if isinstance(raw_val, datetime):
            parsed_date = raw_val.date()
        elif raw_val:
            try:
                parsed_date = datetime.strptime(str(raw_val).strip()[:10], "%Y-%m-%d").date()
            except ValueError:
                parsed_date = None
        if parsed_date is not None:
            cell.value = parsed_date
            cell.number_format = "dd mmm yyyy"
        else:
            cell.value = str(raw_val) if raw_val else "-"
    elif header_name == amount_col:
        cell.value = _to_int_amount(raw_val)
        cell.number_format = '"Rs" #,##0'
    elif header_name == phone_col:
        cell.value = str(raw_val).strip() if raw_val and str(raw_val).strip() else "-"
        cell.number_format = "@"
    else:
        if raw_val is None or (isinstance(raw_val, str) and not raw_val.strip()):
            cell.value = "-"
        else:
            cell.value = raw_val

    if header_name in centre_cols:
        cell.alignment = Alignment(horizontal="center", vertical="center")
    elif header_name == amount_col:
        cell.alignment = Alignment(horizontal="right", vertical="center")
    else:
        cell.alignment = Alignment(horizontal="left", vertical="center")


def build_formatted_excel(
    report_type: str,
    headers: List[str],
    rows: List[List[Any]],
) -> bytes:
    """Build a styled A4-landscape temple Excel workbook matching standalone specs."""
    kind = "bookings" if report_type == "bookings" else "donations"
    spec = EXCEL_SPECS[kind]
    last_col_idx = len(headers)
    last_col_letter = get_column_letter(last_col_idx)
    grid_border = _grid_border()

    wb = Workbook()
    ws = wb.active
    ws.title = spec["sheet_name"]
    ws.views.sheetView[0].showGridLines = False

    _apply_excel_banner(ws, last_col_letter, spec["title"], _format_generated_on())

    header_row = 6
    ws.row_dimensions[header_row].height = 30
    header_fill = PatternFill("solid", fgColor=HEX_MAROON)
    header_font = Font(name=EXCEL_FONT, size=10, bold=True, color="FFFFFF")
    header_align = Alignment(horizontal="center", vertical="center", wrap_text=True)

    for col_idx, h_name in enumerate(headers, start=1):
        cell = ws.cell(row=header_row, column=col_idx, value=h_name)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_align
        cell.border = grid_border

    data_font = Font(name=EXCEL_FONT, size=10, color="1F1F1F")
    zebra_fill = PatternFill("solid", fgColor=HEX_ZEBRA)

    if rows:
        first_row = header_row + 1
        last_row = header_row + len(rows)

        for row_offset, row_vals in enumerate(rows):
            r_idx = first_row + row_offset
            ws.row_dimensions[r_idx].height = 22
            is_zebra = (r_idx - header_row) % 2 == 0

            for c_idx, h_name in enumerate(headers, start=1):
                raw_val = row_vals[c_idx - 1] if c_idx - 1 < len(row_vals) else ""
                cell = ws.cell(row=r_idx, column=c_idx)
                cell.font = data_font
                cell.border = grid_border
                if is_zebra:
                    cell.fill = zebra_fill
                _apply_excel_cell_value(cell, h_name, raw_val, spec)

        status_col_letter = get_column_letter(headers.index(spec["status_col_name"]) + 1)
        amount_col_letter = get_column_letter(headers.index(spec["amount_col_name"]) + 1)
        status_range = f"{status_col_letter}{first_row}:{status_col_letter}{last_row}"

        for text, fg, bg in STATUS_RULES[kind]:
            ws.conditional_formatting.add(
                status_range,
                CellIsRule(
                    operator="equal",
                    formula=[f'"{text}"'],
                    font=Font(name=EXCEL_FONT, size=10, bold=True, color=fg),
                    fill=PatternFill("solid", fgColor=bg),
                ),
            )

        status_abs = f"{status_col_letter}{first_row}:{status_col_letter}{last_row}"
        amount_abs = f"{amount_col_letter}{first_row}:{amount_col_letter}{last_row}"
    else:
        empty_row = header_row + 1
        last_row = empty_row
        ws.merge_cells(f"A{empty_row}:{last_col_letter}{empty_row}")
        empty_cell = ws.cell(
            row=empty_row,
            column=1,
            value="No records found for selected criteria.",
        )
        empty_cell.font = Font(name=EXCEL_FONT, size=10, italic=True, color="666666")
        empty_cell.alignment = Alignment(horizontal="center", vertical="center")
        ws.row_dimensions[empty_row].height = 26
        for c_idx in range(1, last_col_idx + 1):
            ws.cell(row=empty_row, column=c_idx).border = grid_border

    sum_start = last_row + 2
    cream_fill = PatternFill("solid", fgColor=HEX_CREAM)
    label_font = Font(name=EXCEL_FONT, size=10, bold=True, color=HEX_MAROON)
    val_font = Font(name=EXCEL_FONT, size=10, bold=True, color="1F1F1F")

    for idx, (label, formula_fn, num_fmt) in enumerate(spec["summary"]):
        r_idx = sum_start + idx
        ws.row_dimensions[r_idx].height = 20
        ws.merge_cells(f"A{r_idx}:B{r_idx}")

        lbl_cell = ws.cell(row=r_idx, column=1, value=label)
        lbl_cell.font = label_font
        lbl_cell.fill = cream_fill
        lbl_cell.alignment = Alignment(horizontal="left", vertical="center")

        ws.cell(row=r_idx, column=2).fill = cream_fill

        val = formula_fn(header_row + 1, last_row, status_abs, amount_abs) if rows else 0
        val_cell = ws.cell(row=r_idx, column=3, value=val)
        val_cell.font = val_font
        val_cell.fill = cream_fill
        val_cell.alignment = Alignment(horizontal="right", vertical="center")
        val_cell.number_format = num_fmt

        for c_idx in (1, 2, 3):
            ws.cell(row=r_idx, column=c_idx).border = grid_border

    footer_row = sum_start + len(spec["summary"]) + 1
    ws.row_dimensions[footer_row].height = 20
    ws.merge_cells(f"A{footer_row}:{last_col_letter}{footer_row}")
    footer_cell = ws.cell(row=footer_row, column=1, value=REPORT_FOOTER_NOTE)
    footer_cell.font = Font(name=EXCEL_FONT, size=9, italic=True, color="777777")
    footer_cell.alignment = Alignment(horizontal="center", vertical="center")
    gold_top = Side(style="medium", color=HEX_GOLD)
    for c_idx in range(1, last_col_idx + 1):
        ws.cell(row=footer_row, column=c_idx).border = Border(top=gold_top)

    for c_idx, width in enumerate(spec["widths"], start=1):
        if c_idx <= last_col_idx:
            ws.column_dimensions[get_column_letter(c_idx)].width = width

    ws.freeze_panes = f"A{header_row + 1}"
    ws.print_title_rows = f"{header_row}:{header_row}"
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.orientation = ws.ORIENTATION_LANDSCAPE
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.page_margins.left = 0.4
    ws.page_margins.right = 0.4
    ws.page_margins.top = 0.5
    ws.page_margins.bottom = 0.6
    ws.oddFooter.right.text = "Page &P of &N"

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _make_numbered_canvas(report_title: str, generated_str: str):
    """Create a ReportLab Canvas subclass that paints temple chrome and Page X of Y."""
    page_w, page_h = A4
    ml = 14 * mm
    maroon = colors.HexColor(f"#{HEX_MAROON}")
    gold = colors.HexColor(f"#{HEX_GOLD}")
    subtitle_color = colors.HexColor(f"#{HEX_SUBTITLE}")
    muted_dark = colors.HexColor("#555555")
    muted_footer = colors.HexColor("#666666")

    class NumberedTempleCanvas(canvas.Canvas):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs)
            self._saved_page_states: List[Dict[str, Any]] = []

        def showPage(self):
            self._saved_page_states.append(dict(self.__dict__))
            self._startPage()

        def save(self):
            total_pages = len(self._saved_page_states)
            for state in self._saved_page_states:
                self.__dict__.update(state)
                self._draw_chrome(total_pages)
                super().showPage()
            super().save()

        def _draw_chrome(self, total_pages: int) -> None:
            self.saveState()

            # Double ornamental temple border (maroon outer + gold inner)
            self.setStrokeColor(maroon)
            self.setLineWidth(1.6)
            self.rect(7 * mm, 7 * mm, page_w - 14 * mm, page_h - 14 * mm, stroke=1, fill=0)

            self.setStrokeColor(gold)
            self.setLineWidth(0.6)
            self.rect(8.8 * mm, 8.8 * mm, page_w - 17.6 * mm, page_h - 17.6 * mm, stroke=1, fill=0)

            inner_w = page_w - 17.6 * mm
            band_top = page_h - 8.8 * mm
            maroon_y = band_top - 24 * mm

            self.setFillColor(maroon)
            self.rect(8.8 * mm, maroon_y, inner_w, 24 * mm, stroke=0, fill=1)

            self.setFillColor(colors.white)
            self.setFont("Times-Bold", 17)
            self.drawCentredString(page_w / 2, maroon_y + 13 * mm, TEMPLE_NAME)

            self.setFillColor(subtitle_color)
            self.setFont("Helvetica", 9.5)
            self.drawCentredString(page_w / 2, maroon_y + 5.5 * mm, TEMPLE_PLACE)

            gold_y = maroon_y - 9 * mm
            self.setFillColor(gold)
            self.rect(8.8 * mm, gold_y, inner_w, 9 * mm, stroke=0, fill=1)

            self.setFillColor(maroon)
            self.setFont("Helvetica-Bold", 12)
            self.drawCentredString(page_w / 2, gold_y + 2.8 * mm, report_title)

            self.setFillColor(muted_dark)
            self.setFont("Helvetica-Oblique", 8)
            self.drawRightString(page_w - ml, gold_y - 5 * mm, generated_str)

            self.setStrokeColor(gold)
            self.setLineWidth(0.7)
            self.line(ml, 16 * mm, page_w - ml, 16 * mm)

            self.setFillColor(muted_footer)
            self.setFont("Helvetica-Oblique", 8)
            self.drawCentredString(page_w / 2, 11.2 * mm, REPORT_FOOTER_NOTE)

            self.setFont("Helvetica", 8)
            self.drawRightString(
                page_w - ml,
                11.2 * mm,
                f"Page {self._pageNumber} of {total_pages}",
            )

            self.restoreState()

    return NumberedTempleCanvas


def _format_pdf_status(raw_status: Any) -> Tuple[str, str]:
    upper = str(raw_status or "").strip().upper()
    if not upper:
        return "-", "#1F1F1F"
    label = upper.replace("_", " ").title()
    color_hex = STATUS_PDF_COLORS.get(upper, "#1F1F1F")
    return label, color_hex


def build_formatted_pdf(
    report_type: str,
    headers: List[str],
    rows: List[List[Any]],
) -> bytes:
    """Build an A4-portrait maroon/gold temple PDF report matching standalone specs."""
    kind = "bookings" if report_type == "bookings" else "donations"
    spec = PDF_SPECS[kind]
    title = spec["title"]
    generated_str = _format_generated_on()

    page_w, page_h = A4
    ml = 14 * mm
    header_h = 40 * mm

    maroon = colors.HexColor(f"#{HEX_MAROON}")
    cream = colors.HexColor(f"#{HEX_CREAM}")
    zebra = colors.HexColor(f"#{HEX_ZEBRA}")
    grid_color = colors.HexColor(f"#{HEX_GRID}")

    align_map = {
        "LEFT": TA_LEFT,
        "CENTER": TA_CENTER,
        "RIGHT": TA_RIGHT,
    }

    header_styles = {
        a: ParagraphStyle(
            f"tbl_hdr_{a}",
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=10.5,
            textColor=colors.white,
            alignment=TA_CENTER,
        )
        for a in align_map
    }
    cell_styles = {
        a: ParagraphStyle(
            f"tbl_cell_{a}",
            fontName="Helvetica",
            fontSize=8,
            leading=10,
            textColor=colors.HexColor("#1F1F1F"),
            alignment=align_map[a],
        )
        for a in align_map
    }

    story: List[Any] = []
    table_data: List[List[Any]] = [
        [Paragraph(escape(str(h)), header_styles[spec["aligns"][idx]]) for idx, h in enumerate(headers)]
    ]

    status_col_idx = headers.index("Status") if "Status" in headers else -1
    amount_col_idx = headers.index("Amount") if "Amount" in headers else -1

    total_count = len(rows)
    confirmed_count = 0
    cancelled_count = 0
    confirmed_amount = 0

    for row in rows:
        raw_status = str(row[status_col_idx] if status_col_idx >= 0 else "").strip().upper()
        amt_val = _to_int_amount(row[amount_col_idx]) if amount_col_idx >= 0 else 0

        if raw_status == spec["confirmed_status"]:
            confirmed_count += 1
            confirmed_amount += amt_val
        elif raw_status == "CANCELLED":
            cancelled_count += 1

        styled_row: List[Any] = []
        for c_idx, val in enumerate(row):
            align = spec["aligns"][c_idx]
            if c_idx == status_col_idx:
                label, color_hex = _format_pdf_status(val)
                styled_row.append(
                    Paragraph(
                        f'<font color="{color_hex}"><b>{escape(label)}</b></font>',
                        cell_styles[align],
                    )
                )
            elif c_idx == amount_col_idx:
                styled_row.append(
                    Paragraph(escape(f"Rs {amt_val:,}"), cell_styles[align])
                )
            else:
                text = str(val).strip() if val is not None and str(val).strip() else "-"
                styled_row.append(Paragraph(escape(text), cell_styles[align]))
        table_data.append(styled_row)

    pad_tb = spec["row_padding"]
    tbl_cmds: List[Any] = [
        ("BACKGROUND", (0, 0), (-1, 0), maroon),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), pad_tb),
        ("BOTTOMPADDING", (0, 0), (-1, -1), pad_tb),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("GRID", (0, 0), (-1, -1), 0.4, grid_color),
        ("BOX", (0, 0), (-1, -1), 0.7, maroon),
    ]

    if rows:
        for r_idx in range(1, len(table_data)):
            if r_idx % 2 == 0:
                tbl_cmds.append(("BACKGROUND", (0, r_idx), (-1, r_idx), zebra))
        main_tbl = Table(table_data, colWidths=spec["col_widths"], repeatRows=1)
        main_tbl.setStyle(TableStyle(tbl_cmds))
        story.append(main_tbl)
    else:
        empty_row_style = ParagraphStyle(
            "empty_row",
            fontName="Helvetica-Oblique",
            fontSize=9,
            leading=12,
            textColor=colors.HexColor("#666666"),
            alignment=TA_CENTER,
        )
        empty_cells = [Paragraph("No records found for selected criteria.", empty_row_style)] + [
            "" for _ in range(len(headers) - 1)
        ]
        table_data.append(empty_cells)
        tbl_cmds.extend(
            [
                ("SPAN", (0, 1), (-1, 1)),
                ("TOPPADDING", (0, 1), (-1, 1), 10),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 10),
            ]
        )
        main_tbl = Table(table_data, colWidths=spec["col_widths"], repeatRows=1)
        main_tbl.setStyle(TableStyle(tbl_cmds))
        story.append(main_tbl)

    story.append(Spacer(1, 7 * mm))

    sum_lbl_style = ParagraphStyle(
        "sum_lbl",
        fontName="Helvetica-Bold",
        fontSize=8.5,
        leading=11,
        textColor=maroon,
        alignment=TA_LEFT,
    )
    sum_val_style = ParagraphStyle(
        "sum_val",
        fontName="Helvetica-Bold",
        fontSize=8.5,
        leading=11,
        textColor=colors.HexColor("#1F1F1F"),
        alignment=TA_RIGHT,
    )

    l_total, l_conf, l_canc, l_amt = spec["summary_labels"]
    sum_rows = [
        [Paragraph(escape(l_total), sum_lbl_style), Paragraph(f"{total_count:,}", sum_val_style)],
        [Paragraph(escape(l_conf), sum_lbl_style), Paragraph(f"{confirmed_count:,}", sum_val_style)],
        [Paragraph(escape(l_canc), sum_lbl_style), Paragraph(f"{cancelled_count:,}", sum_val_style)],
        [Paragraph(escape(l_amt), sum_lbl_style), Paragraph(f"Rs {confirmed_amount:,}", sum_val_style)],
    ]
    sum_tbl = Table(sum_rows, colWidths=[48 * mm, 32 * mm], hAlign="RIGHT")
    sum_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), cream),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("BOX", (0, 0), (-1, -1), 0.8, maroon),
                ("INNERGRID", (0, 0), (-1, -1), 0.4, grid_color),
            ]
        )
    )
    story.append(sum_tbl)

    buf = io.BytesIO()
    frame = Frame(
        ml,
        20 * mm,
        page_w - 2 * ml,
        page_h - 8.8 * mm - header_h - 20 * mm - 4 * mm,
        leftPadding=0,
        rightPadding=0,
        topPadding=2 * mm,
        bottomPadding=0,
    )
    doc = BaseDocTemplate(
        buf,
        pagesize=A4,
        title=f"{title.title()} - {TEMPLE_NAME.title()}",
        author=TEMPLE_NAME.title(),
    )
    doc.addPageTemplates([PageTemplate(id="main", frames=[frame])])
    doc.build(story, canvasmaker=_make_numbered_canvas(title, generated_str))
    return buf.getvalue()
