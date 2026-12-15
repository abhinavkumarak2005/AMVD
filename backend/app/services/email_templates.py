import base64
from html import escape
from pathlib import Path
from typing import Literal

TEMPLE_LOGO_PATH = Path(__file__).resolve().parent.parent / "assets" / "temple-logo.png"


def get_temple_logo_bytes() -> bytes:
    if TEMPLE_LOGO_PATH.exists():
        return TEMPLE_LOGO_PATH.read_bytes()
    return b""


def render_otp_email_html(
    *,
    otp_code: str,
    recipient_email: str,
    recipient_name: str = "Devotee",
    purpose: Literal["signup", "reset", "confirm"] = "signup",
    expiry_minutes: int = 10,
    inline_cid: bool = True,
) -> str:
    """Render a mobile-first temple-themed OTP email matching the website UI and palette."""
    if inline_cid:
        logo_src = "cid:temple-logo"
    else:
        b64 = base64.b64encode(get_temple_logo_bytes()).decode("ascii")
        logo_src = f"data:image/png;base64,{b64}" if b64 else ""

    safe_name = escape((recipient_name or "Devotee").strip() or "Devotee")
    safe_email = escape(recipient_email.strip())
    safe_otp = escape(otp_code.strip())

    if purpose == "reset":
        badge_text = "Password Reset Request"
        heading_text = "Reset Your Devotee Password"
        intro_text = (
            "We received a request to reset the password for your devotee account. "
            "Enter the 6-digit verification code below to choose a new password."
        )
    elif purpose == "confirm":
        badge_text = "Email Verification"
        heading_text = "Confirm Your Email Address"
        intro_text = (
            "Please enter the 6-digit verification code below to confirm your email "
            "address and complete signing in to your devotee account."
        )
    else:
        badge_text = "New Devotee Registration"
        heading_text = "Verify Your Devotee Account"
        intro_text = (
            "Thank you for joining Arulmigu Manakula Vinayagar Devasthanam online portal. "
            "Enter the 6-digit verification code below to activate your account for seva bookings and e-Hundi offerings."
        )

    logo_img_html = (
        f'<img src="{logo_src}" width="44" height="66" alt="Arulmigu Manakula Vinayagar" '
        f'style="display:block;border:0;outline:none;width:44px;height:66px;max-width:44px;margin:0 auto;" />'
        if logo_src
        else ""
    )

    return f"""<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no" />
  <title>{escape(heading_text)} - Arulmigu Manakula Vinayagar Devasthanam</title>
  <style type="text/css">
    html, body {{
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      height: 100% !important;
      -webkit-text-size-adjust: 100% !important;
      -ms-text-size-adjust: 100% !important;
    }}
    body, table, td, p, a, li, span {{
      -webkit-text-size-adjust: 100% !important;
      -ms-text-size-adjust: 100% !important;
    }}
    table, td {{
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
      box-sizing: border-box;
    }}
    img {{
      -ms-interpolation-mode: bicubic;
      border: 0;
      outline: none;
    }}
    a[x-apple-data-detectors], u + #body a, #MessageViewBody a {{
      color: inherit !important;
      text-decoration: none !important;
      font-size: inherit !important;
      font-family: inherit !important;
      font-weight: inherit !important;
      line-height: inherit !important;
    }}
    @media only screen and (max-width: 600px) {{
      .email-outer {{
        padding: 14px 10px !important;
      }}
      .email-card {{
        border-radius: 18px !important;
      }}
      .email-header {{
        padding: 22px 18px 18px !important;
      }}
      .email-body {{
        padding: 22px 18px 20px !important;
      }}
      .email-heading {{
        font-size: 20px !important;
      }}
      .otp-box-cell {{
        padding: 18px 12px !important;
      }}
      .otp-pill {{
        padding: 10px 16px !important;
      }}
      .otp-code {{
        font-size: 26px !important;
        letter-spacing: 5px !important;
        padding-left: 5px !important;
      }}
      .email-footer {{
        padding: 16px 14px !important;
      }}
    }}
  </style>
</head>
<body id="body" style="margin:0;padding:0;width:100%;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;background-color:#fdf8f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1c1917;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:#fdf8f0;background-image:linear-gradient(180deg,#fdf8f0 0%,#f9efe0 55%,#f4e4cb 100%);">
    <tr>
      <td align="center" class="email-outer" style="padding:20px 12px;">
        <!--[if mso]>
        <table role="presentation" align="center" border="0" cellpadding="0" cellspacing="0" width="560">
        <tr><td>
        <![endif]-->
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="email-card" style="width:100%;max-width:560px;table-layout:fixed;background-color:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e6d5b8;box-shadow:0 10px 28px rgba(46,36,23,0.08);">
          <!-- Top Temple Olive Notice Strip -->
          <tr>
            <td style="background-color:#3a4222;background-image:linear-gradient(90deg,#3a4222 0%,#4c5a26 50%,#3a4222 100%);padding:10px 14px;text-align:center;border-bottom:2px solid #c99a3e;">
              <span style="font-size:10.5px;font-weight:600;letter-spacing:0.8px;text-transform:uppercase;color:#f5deb3;line-height:1.4;display:block;">
                Arulmigu Manakula Vinayagar Devasthanam &middot; Puducherry
              </span>
            </td>
          </tr>

          <!-- Warm Cream & Gold Emblem Header (matching AuthModal UI) -->
          <tr>
            <td class="email-header" style="background-color:#faf0e1;background-image:linear-gradient(135deg,#FAF0E1 0%,#F4E3CB 100%);padding:24px 22px 20px;text-align:center;border-bottom:1px solid #ead8bd;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto 10px;">
                <tr>
                  <td style="background-color:#fffdf8;border:1px solid #d9b56c;border-radius:14px;padding:7px 10px;">
                    {logo_img_html}
                  </td>
                </tr>
              </table>
              <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:700;color:#3b2412;line-height:1.25;">
                Arulmigu Manakula
              </p>
              <p style="margin:2px 0 10px;font-size:10px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#c99a3e;">
                Vinayagar Devasthanam
              </p>
              <span style="display:inline-block;background-color:#ffffff;border:1px solid #dfc594;border-radius:999px;padding:4px 12px;font-size:11px;font-weight:700;color:#4c5a26;">
                {escape(badge_text)}
              </span>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td class="email-body" style="padding:24px 22px 22px;">
              <h1 class="email-heading" style="margin:0 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:21px;font-weight:700;color:#1c1917;line-height:1.3;">
                {escape(heading_text)}
              </h1>
              <p style="margin:0 0 8px;font-size:14px;line-height:1.55;color:#57534e;">
                Vanakkam <strong style="color:#1c1917;">{safe_name}</strong>,
              </p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:#57534e;">
                {escape(intro_text)}
              </p>

              <!-- OTP Display Tile -->
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:#faf7f2;border:1.5px solid #d9b56c;border-radius:16px;">
                <tr>
                  <td class="otp-box-cell" style="padding:20px 14px;text-align:center;">
                    <p style="margin:0 0 8px;font-size:10px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#78716c;">
                      One-Time Verification Code
                    </p>
                    <div class="otp-pill" style="display:inline-block;max-width:100%;background-color:#ffffff;border:1px solid #e7d7bc;border-radius:12px;padding:10px 20px;margin:0 auto 10px;">
                      <span class="otp-code" style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:28px;font-weight:800;letter-spacing:6px;color:#1c1917;padding-left:6px;white-space:nowrap;">
                        {safe_otp}
                      </span>
                    </div>
                    <div>
                      <span style="display:inline-block;background-color:#fff3e6;border:1px solid #f4c798;border-radius:999px;padding:4px 12px;font-size:11px;font-weight:600;color:#c96a12;">
                        Valid for {expiry_minutes} minutes
                      </span>
                    </div>
                  </td>
                </tr>
              </table>

              <p style="margin:18px 0 0;font-size:12px;line-height:1.55;color:#78716c;word-break:break-word;overflow-wrap:anywhere;">
                Requested for <strong style="color:#57534e;word-break:break-all;">{safe_email}</strong>. For your security,
                do not share this verification code with anyone. Temple staff will never ask you for an OTP.
              </p>
            </td>
          </tr>

          <!-- Temple Olive Footer Band (matching Website Footer) -->
          <tr>
            <td class="email-footer" style="background-color:#3a4222;padding:16px 20px;text-align:center;border-top:2px solid #c99a3e;">
              <p style="margin:0 0 4px;font-size:12px;font-weight:600;color:#f5deb3;line-height:1.4;">
                Manakula Vinayagar Street, White Town, Puducherry &ndash; 605001, India
              </p>
              <p style="margin:0;font-size:11px;color:#d6d3c4;line-height:1.4;">
                Helpline: +91 413 2336544 &middot; Automated verification email.
              </p>
            </td>
          </tr>
        </table>
        <!--[if mso]>
        </td></tr></table>
        <![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>
"""
