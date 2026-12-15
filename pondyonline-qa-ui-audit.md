
# Live QA, Production-Readiness & UI/UX Audit Report — `pondyonline.com`

**Target URL:** `https://pondyonline.com` → `https://www.pondyonline.com/`  
**Page Title:** Sri Manakula Vinayagar Devasthanam (`Arulmigu Manakula Vinayagar Devasthanam`)  
**Audit Date:** December 5, 2026  
**Status:** Development / Pre-Production (Not Ready for Public Launch)

---

## Executive Summary

The site loads cleanly over HTTPS (`200 OK`) with `0` console errors, `0` failed network requests across audited views, and `0` horizontal overflow issues on desktop (`1280×800`) and mobile (`375×812`). Core interactive widgets—such as the e-Hundi preset/custom amount selector, home Sevas carousel, `/services` category filter chips, and Auth modal state switching—are functional.

However, **critical production blockers remain** before public launch: all 24 footer links (including `Privacy Policy`, `Terms & Conditions`, and `FAQs`) are dead `#` links, the newsletter form does nothing, placeholder contact numbers (`+91 12345 67890`) and uniform test pricing (`₹100` across 14 of 18 sevas) are still active, `#blog` shows `"Coming soon."`, and multiple navigation, contrast, and responsive layout issues degrade usability.

---

## 1. Site Health & Audited Routes

| Route / Check | Observed Behavior | Status |
| :--- | :--- | :--- |
| `https://pondyonline.com` | Redirects cleanly to `https://www.pondyonline.com/` (`HTTP 200`) | Pass |
| Console & Network | `0` console errors; `0` 4xx/5xx requests across `50` observed requests | Pass |
| `/` (Homepage) | Renders Hero, e-Hundi, Services carousel, Timings, Gallery, Blog, Footer | Issues found |
| `/services` | Renders 18 sevas with working category filters (`All`, `Annadhanam`, `pooja`, etc.) | Issues found |
| `/donations` | Standalone e-Hundi donation card; **missing site footer** | Issues found |
| `/book/<uuid>` | Shows `"Devotee Login Required"` gate with `"Sign In / Register"` & `"Back to Services"` | Working |
| `/nonexistent-qa-test` | Returns `HTTP 200` and silently redirects to `/` instead of a 404 page | Needs fix |

---

## 2. Critical Production Blockers & Dev-Stage Mistakes

> [!CAUTION]
> **Do not launch with live payments/donations enabled until legal pages, contact details, and seva pricing are finalized.**

### 2.1 Dead Links & Non-Functional Controls
* **All 24 Footer Links Point to `#`:** Every footer link (`About Us`, `History`, `Pooja Booking`, `Donations`, `Photo Gallery`, `Contact Us`, `Daily Pooja`, `Special Pooja`, `Annadhanam`, `Thiru Kalyanam`, `Maha Abhishekam`, `e-Hundi Kanikkai`, `Temple Timings`, `Festivals & Events`, `News & Updates`, `Spiritual Blog`, `FAQs`, `Privacy Policy`, `Terms & Conditions`, plus Facebook, Instagram, YouTube, and WhatsApp links) resolves to `#` and performs no action.
* **Footer Newsletter Form Does Nothing:** Submitting an empty field or valid email (`test@example.com`) triggers `0` network requests and displays `0` validation or confirmation feedback.
* **Broken Subpage Navbar Anchor Links:** When on `/services` or `/donations`, top navbar hash links (`About Us`, `Timings`, `Gallery`, `Blog`, `Contact Us`) resolve relative to the current route (e.g., `/services#timings`) instead of navigating back to `/#timings`.
* **Missing Scroll Reset on SPA Navigation:** Navigating from a scrolled section on `/` to `/services` preserves the previous scroll offset instead of resetting scroll position to `y = 0`.
* **Inconsistent `"Book Now ›"` Behavior:**
  * On `/`, `"Book Now ›"` is an `<a>` linking to `/book/<uuid>` (`"Devotee Login Required"` page).
  * On `/services`, clicking `"Book Now ›"` triggers an API call and opens the `"Welcome Back"` login modal directly without changing the URL.

### 2.2 Placeholder Data, Unfinished Content & Copy Mistakes
* **Placeholder Phone Number:** `+91 12345 67890` (`tel:+911234567890`) is displayed in the homepage info bar and in the `/services` notice banner (`"For queries, call +91 12345 67890."`).
* **Placeholder / Uniform Seva Pricing:** 14 of the 18 sevas—including high-tier offerings such as `Gold Chariot`, `Silver Chariot`, `Ganapathy Homam`, `Moolavar Gold Kavasam`, `Moolavar Navarathna Diamond Kavasam`, and `Urchavar Thirukalyanam`—are all priced identically at `₹100` (exceptions: `Annadhanam Meals` at `₹5000`; `Annadhanam Prasadha Thonnai` and `Archanai (Online)` at `₹101`). The `/services` banner explicitly refers to these as `"default seva amounts"`.
* **Unfinished Blog Section:** `#blog` displays only `"Coming soon."`.
* **Duplicate & Grammar Errors:**
  * `#timings` Morning Darshan lists `"Thiruvanandal, Thiruvanandal Pooja, Ucchikala Pooja"` (`Thiruvanandal` duplicated).
  * Seva card descriptions read `"Book a Annadhanam seva"`, `"Book a Abhisegam seva"`, `"Book a pooja seva"`, and `"Book a Homam seva"` (`"a"` used before vowels; inconsistent lowercase `"pooja"`).
  * `/services` cards show `"Book at least 1 days ahead"` (plural `"days"` with `1`) and use a lowercase `"pooja"` category chip/badge.
* **Title vs. Heading Mismatch:** Document `<title>` is `"Sri Manakula Vinayagar Devasthanam"` while the on-page heading is `"Arulmigu Manakula Vinayagar Devasthanam"`.
* **International Mobile Validation Bug (Sign Up Modal):** The mobile field restricts input to `"10 digits without any spaces"` even when non-Indian country codes (`+1`, `+44`, `+65`, `+971`, etc.) are selected.

---

## 3. UI, Layout & Responsive Issues

| Area | Viewport | Issue Observed |
| :--- | :--- | :--- |
| **Sticky Header Contrast** | Desktop & Mobile | Translucent header uses dark brown/gold text and dark icons; when scrolled over the dark olive `#contact` footer, the brand name, nav links, `Log In`, and `☰` menu icon become nearly invisible. |
| **Header Brand Wrapping** | Mobile (`375×812`) | `"Arulmigu Manakula VINAYAGAR DEVASTHANAM"` wraps across 4 lines, crowding the `Donate` pill button and touching the header bottom border. |
| **Justified Hero Copy** | Mobile (`375×812`) | Hero paragraphs use `text-justify`, creating large uneven word gaps across narrow lines. |
| **Decorative Flourishes** | Mobile (`375×812`) | Ornamental symbols (`༻❁༺`) around `"History of the Temple"` wrap onto two lines on `375px` screens. |
| **Anchor Scroll Clipping** | Desktop (`1280×800`) | Navigating to `#gallery` or `#blog` positions section titles flush against or partially behind the sticky header. |
| **`/services` Card Alignment** | Desktop (`1280×800`) | `"Annadhanam Prasadha Thonnai"` wraps its title and `Session` value (`"Morning 8 AM, Morning 11 AM, Evening 6.30 PM"`), creating a zero-gap collision (`"SessionMorning 8 AM..."`) and taller card height than neighboring cards. |
| **Services Banner Image Ratio** | Desktop | `IMG_7702-Pf08oVOt.jpg` (`166.4 × 214.4`) renders as a narrow portrait strip beside a wide landscape photo (`353.9 × 224`), leaving asymmetric whitespace. |
| **Near-Duplicate Gallery Images** | Desktop & Mobile | Gallery items 2 & 3 (interior golden pillars) and items 5 & 6 (temple entrance) show nearly identical angles. |
| **Hero Visual & Empty `<img>`** | Desktop & Mobile | The hero visual reuses `/assets/logo-gold-CgcKCP16.png` inside a tall dark-bordered box (pushed below the fold on mobile), and an invisible empty `<img src="" alt="">` remains in the DOM. |
| **Text/Emoji Placeholders for Icons** | Desktop & Mobile | Footer social buttons use `"f"`, `"📷"`, `"▶"`, `"wa"`, and cards/pages use raw emojis (`"🪔"`, `"🛕"`) instead of vector icons. |

### Mobile Viewport Evidence (`375×812`)

The mobile header wrapping (4-line brand stack next to `Donate` and `☰`) and uneven `text-justify` word spacing are directly visible below:

![Mobile header wrapping and justified text spacing on 375px viewport](C:/Users/User/.gemini/antigravity/brain/b83a25e1-3999-43dc-b216-490c8b604160/browser_evidence/c9277066-65d3-40ed-bb2b-be9ba79553d1/final_step_173.png)

---

## 4. SEO & Accessibility Gaps

* **Missing Social & Canonical Meta Tags:** No OpenGraph (`og:title`, `og:description`, `og:image`, `og:url`), Twitter Card (`twitter:card`), or `<link rel="canonical">` tags are present in `<head>`.
* **Scroll-Reveal Hides Headings Before Scroll:** At `y = 0`, `#timings`, `#gallery`, and `#blog` sections have hidden headings (`visible: false`), keeping them absent from the accessibility tree until scrolled into view.
* **Missing ARIA Semantics:**
  * Auth modal (`"Welcome Back"` / `"Join the Devotee Community"`) lacks `role="dialog"` and `aria-modal="true"`.
  * Icon buttons (modal `×`, password visibility toggle, mobile `☰` menu) lack `aria-label` attributes.
  * Newsletter `<input type="email">` relies solely on `placeholder="Enter your email"` without a `<label>` or `aria-label`.
* **Mismatched `alt` Text:** The e-Hundi image (`IMG_7714-DQswdxw2.jpg`) displays a stainless-steel donation Hundi box, but its `alt` attribute is `"Arulmigu Manakula Vinayagar Temple — Procession"`.

---

## 5. Prioritized Action Plan & UI Improvement Tips

### P0 — Must Fix Before Production Launch
1. **Replace All Placeholder Content:** Update `+91 12345 67890` with the official temple office contact number, finalize real Seva pricing (removing `"default seva amounts"`), fix `"Thiruvanandal"` duplication, and either populate `#blog` or hide the section until articles are ready.
2. **Implement Footer Pages & Form Handling:** Build and link real `Privacy Policy`, `Terms & Conditions`, `Refund / Cancellation Policy`, and `FAQs` pages; wire up or remove the newsletter form; add the site footer to `/donations`.
3. **Fix Routing & Navigation:** Prefix navbar hash links with `/` (e.g., `/#timings`) so they work from `/services` and `/donations`, reset `window.scrollTo(0, 0)` on route changes, unify `"Book Now ›"` behavior across `/` and `/services`, and add a proper 404 route fallback.
4. **Fix Sticky Header Contrast:** Apply a high-opacity warm ivory backdrop (e.g., `rgba(253, 248, 240, 0.96)`) with a subtle bottom border so header text/icons remain readable over the dark olive footer, and add `scroll-margin-top` to all `#section` anchors.

### P1 — High-Impact UI/UX Improvements
5. **Refine Mobile Header & Hero Typography:** Keep the mobile header brand compact (1–2 lines with `whitespace-nowrap` or shorter subtitle below `640px`), switch mobile hero paragraphs from `text-justify` to `text-left`, and place a real temple sanctum/gopuram photograph prominently rather than repeating the circular logo in a dark box.
6. **Standardize `/services` Cards:** Use equal-height flex cards (`flex flex-col justify-between h-full`), lay out `Session` / `Advance` metadata in a clean 2-column grid to prevent `"SessionMorning..."` collisions, fix pluralization (`1 day` vs `N days`) and article usage (`an Annadhanam`, `an Abhishekam`), and capitalize `"Pooja"` consistently.
7. **Upgrade Visual Assets & Icons:** Replace `"f"`, `"📷"`, `"▶"`, `"wa"`, `"🪔"`, and `"🛕"` with crisp SVG icons (e.g., Lucide) styled in the gold/olive palette; replace near-duplicate gallery images with distinct temple views; match aspect ratios in the Services banner.
8. **Build Devotee Trust Around e-Hundi & Sign-Up:** Display registration info (`Reg: PY-DHRE-00103`), receipt/tax details, and accepted payment methods clearly near the e-Hundi CTA; allow country-appropriate phone length validation when non-`+91` codes are chosen.

### P2 — SEO & Accessibility Polish
9. Add `og:*`, `twitter:*`, and `<link rel="canonical">` meta tags; align `<title>` and `<h1>` naming.
10. Add `role="dialog"`, `aria-modal="true"`, `aria-label` on all icon buttons and the newsletter input, correct the e-Hundi `alt` text, remove the empty `<img src="" alt="">`, and ensure headings remain accessible in the DOM before scroll-reveal animations trigger.
