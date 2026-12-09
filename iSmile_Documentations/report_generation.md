# ENGINEERING PROMPT
# PREMIUM CRM PDF REPORT GENERATION SYSTEM
## Approved Cover Design: Healthcare Signature — Design 06

## 1. Role and Objective

Act as a senior full-stack software engineer, enterprise UI/UX designer, data visualisation specialist, and professional document design expert.

Redesign and implement the existing PDF report generation functionality within the Reports module of the CRM.

The generated PDF must look like a professionally designed executive business intelligence report prepared for clinic owners, healthcare management teams, operations managers, and business stakeholders.

The final output must not look like a screenshot, browser printout, or direct replication of the existing dashboard.

Build a dedicated, reusable PDF reporting design system with:

- Premium branded cover pages
- Professional typography
- Consistent page layouts
- Intelligent pagination
- Accurate data visualisation
- Structured information hierarchy
- Dynamic report content
- Professional tables
- Consistent spacing and alignment
- Print-optimised rendering
- Management-ready presentation

The approved visual direction for the cover page is Healthcare Signature — Design 06.

Implement the actual working PDF generation functionality, not just a design mockup.

---

## 2. Scope of Implementation

Apply the PDF reporting design system across all existing reporting sections:

- Overview
- Analytics
- Services
- Monthly COO Report
- crwdForce Consultant
- Ideal Patient Profile

Support existing reporting periods:

- Monthly
- Quarterly
- Yearly
- Custom date ranges, where currently supported

The PDF must respect:

- Selected reporting section
- Selected reporting period
- Active filters
- Applicable comparison period
- Clinic branding
- User permissions
- Available reporting data

Preserve existing database connections, reporting calculations, business logic, authentication, and functionality.

Do not redesign or modify the existing dashboard interface unless technically necessary for PDF export integration.

---

## 3. Global PDF Design Direction

Create a premium, minimalist corporate healthcare reporting aesthetic.

The document should feel like a professionally prepared management consultancy report combined with a modern enterprise business intelligence report.

### Visual characteristics

- Full-page branded blue cover
- Clean white internal pages
- Strong visual hierarchy
- Generous whitespace
- Consistent alignment
- Professional chart visualisation
- Balanced information density
- Subtle borders
- Minimal decorative elements
- Consistent branding
- Executive-level presentation

### Avoid

- Dashboard screenshots
- Browser-print-style layouts
- Excessive gradients on internal pages
- Heavy shadows
- Glassmorphism
- Oversized decorative elements
- Unnecessary icons
- Excessive rounded containers
- Crowded content
- Inconsistent margins
- Large areas of dark backgrounds on internal pages
- Excessive colours
- Unnecessary blank pages

The cover page may contain approved decorative blue gradients and curved vector elements.

Internal pages must prioritise readability and data presentation.

---

## 4. PDF Page Specifications

### Document format

- Paper size: A4
- Dimensions: 210 × 297 mm
- Orientation: Portrait
- Landscape: Only when necessary for exceptionally wide data tables
- Cover page: Full-bleed background
- Internal pages: White background

### Internal page margins

- Top: 18 mm
- Bottom: 18 mm
- Left: 16 mm
- Right: 16 mm

Reserve dedicated space for headers and footers within the layout calculations.

### Layout system

- Grid: 12 columns
- Base spacing unit: 4 pt
- Standard spacing increments: 4, 8, 12, 16, 24 and 32 pt
- Column gutter: 12 pt
- Card internal padding: 12–16 pt
- Section spacing: 20–24 pt
- Card corner radius: 6 pt
- Border thickness: 0.5–0.75 pt

Use consistent alignment and spacing across all pages.

Every internal component must remain inside the printable content area.

---

## 5. Global PDF Colour System

Create centralised design tokens for PDF styling.

### Brand colours

- Cover primary navy: #10365E
- Primary text navy: #102D49
- Primary brand blue: #245DA8
- Cover highlight blue: #327DCF
- Cover secondary blue: #154579
- Cover decorative line: #80B9F2
- Accent orange: #FFAA24

### Supporting colours

- Primary text: #172B40
- Secondary text: #64748B
- Muted background: #F5F7FA
- Border colour: #E2E8F0
- Page background: #FFFFFF
- Cover secondary text: #D0E1F5
- Cover metadata text: #B7D3F2

### Performance colours

- Positive: #249A68
- Negative: #C94B4B
- Warning: #D99B24
- Neutral: #64748B

Use navy and blue as the primary visual colours.

Orange should be used selectively for brand accents and important visual highlights.

Green and red must represent meaningful business outcomes rather than simply numerical increases or decreases.

For example, an increase in appointment completion rate may be positive, while an increase in no-show rate may be negative.

Maintain accessible colour contrast and ensure charts remain understandable in grayscale printing.

---

## 6. Typography System

Use the existing CRM brand font if it is suitable for PDF rendering.

Otherwise, use Inter or an equivalent professional sans-serif typeface.

Embed all required fonts into the PDF.

### Typography hierarchy

| Component | Font size | Weight |
|---|---:|---|
| Cover headline | 36–44 pt | Bold |
| Cover reporting period | 18–22 pt | Medium |
| Cover eyebrow label | 9–11 pt | Medium |
| Cover supporting details | 10–12 pt | Regular |
| Page title | 22–26 pt | Semibold |
| Section heading | 15–17 pt | Semibold |
| Subsection heading | 11–13 pt | Semibold |
| KPI number | 26–32 pt | Bold |
| KPI label | 9–10 pt | Medium |
| Body text | 10–11 pt | Regular |
| Table text | 9–10 pt | Regular |
| Chart labels | 9–10 pt | Medium |
| Supporting metadata | 8–9 pt | Regular |
| Footer | 8 pt | Regular |

Use comfortable line spacing.

Use tabular numerals for percentages, financial values, statistical data, and numerical tables where supported.

Do not excessively reduce font sizes to fit content onto a page.

All text must remain sharp, selectable, searchable, and readable.

---

## 7. APPROVED COVER PAGE DESIGN — HEALTHCARE SIGNATURE

This is the approved and selected cover design.

Do not replace it with another cover design, generic report template, white cover, or alternative layout.

The design must communicate professionalism, healthcare identity, operational intelligence, and premium brand positioning.

### 7.1 Cover background

Use a full-page deep navy-blue background.

Primary background:

#10365E

The background must extend across the entire A4 page without white borders or margins in the digital PDF.

Render the background using native PDF shapes, SVG graphics, or reliable print-compatible vector elements.

Do not use a screenshot or flattened raster image of the entire cover.

### 7.2 Signature curved graphical element

Create a large, smooth, flowing blue curved shape positioned on the right-hand side of the cover.

The graphical shape must:

- Begin near the upper-right edge of the page.
- Extend continuously towards the bottom-right edge.
- Curve inward gently around the middle and lower portions.
- Create an elegant, organic healthcare-inspired silhouette.
- Occupy approximately 30–45% of the page width, depending on vertical position.
- Remain behind all text and branding.
- Extend beyond the page boundaries where appropriate.
- Be clipped cleanly within the A4 page.

Use a subtle gradient within the curved shape:

- Highlight blue: #327DCF
- Secondary blue: #154579

The shape should appear premium and understated.

Do not introduce sharp angular shapes, geometric triangles, decorative photography, or unrelated illustrations.

### 7.3 Secondary curved line

Add a thin, flowing curved outline within the primary blue shape.

Specifications:

- Colour: #80B9F2
- Opacity: Approximately 40%
- Stroke width: 0.75–1.25 pt
- No fill
- Follow the organic direction of the primary curved element

This line adds depth without competing with the report title.

An additional subtle, low-opacity circular element may be positioned near the bottom-right corner, consistent with the approved reference.

### 7.4 Reference vector geometry

Use a scalable vector coordinate system with a viewBox of:

0 0 297 420

The following path geometry defines the approved visual direction.

Primary curved shape:

M297 0 H219 C219 148 153 186 153 303 C153 350 180 391 212 420 H297 Z

Secondary curved outline:

M297 0 H264 C264 173 193 219 193 313 C193 360 216 400 241 420

Scale these vector elements proportionally to the A4 page.

The geometry may be adjusted slightly to accommodate the PDF rendering engine, provided the approved visual appearance is preserved.

### 7.5 Clinic logo placement

Position the original clinic logo in the upper-left corner.

Recommended placement:

- Left offset: 18–20 mm
- Top offset: 20–24 mm
- Maximum width: 40–48 mm
- Maintain the original aspect ratio

Use the actual clinic logo from the existing CRM branding assets.

Use an approved white or reversed logo variant where available.

If only a standard logo exists, use an appropriate contrast-preserving treatment without distorting or arbitrarily recolouring the logo.

Do not recreate the logo using plain text.

Do not use a placeholder logo in the production PDF.

The logo must dynamically reflect the selected clinic or organisation where the CRM supports multiple clinics.

### 7.6 Executive report eyebrow label

Position a small uppercase report category label above the main report title.

Example:

EXECUTIVE REPORT

Style:

- Colour: #C5DDF8
- Font size: 9–11 pt
- Font weight: Medium
- Letter spacing: 1.5–2 pt
- Alignment: Left

The label must remain visually secondary to the main title.

### 7.7 Orange signature accent

Add a thin vertical orange line immediately to the left of the main report title.

Specifications:

- Colour: #FFAA24
- Width: Approximately 2–3 pt
- Height: Automatically adjusted to the title block
- Positioned with adequate separation from the headline
- Aligned to the top and bottom of the main title area

This orange line is a signature design element.

Do not replace it with a horizontal line or remove it.

Avoid additional large orange decorative shapes.

### 7.8 Main report title

Display the report title in large, bold, white typography.

Default comprehensive report title:

Clinic
Performance
Report

Typography:

- Font: Existing approved brand font or Inter
- Font size: Approximately 36–44 pt
- Weight: Bold
- Colour: #FFFFFF
- Alignment: Left
- Line height: 1.05–1.15
- Slightly tightened letter spacing

The title should occupy the upper-middle portion of the cover.

Recommended positioning:

- Left: Approximately 27–30 mm, following the orange accent
- Top: Approximately 95–105 mm

Maintain the approved visual hierarchy and substantial negative space.

Dynamically adapt line wrapping for different report names.

Long report titles must not overlap the curved shape in a manner that compromises readability.

Do not use fixed-height text containers that may cause clipping.

### 7.9 Dynamic report titles

Automatically generate the cover title based on the selected report section.

Examples:

Overview:

Clinic Performance Report

Analytics:

Clinic Analytics Report

Services:

Services Performance Report

Monthly COO Report:

Monthly COO Report

crwdForce Consultant:

crwdForce Consultant Report

Ideal Patient Profile:

Ideal Patient Profile Report

Comprehensive export:

Clinic Performance & Management Report

Do not hardcode the default report title for every report type.

### 7.10 Reporting month or period

Position the selected reporting period below the main report title.

Examples:

December 2026

Q4 2026

Annual Report 2026

Typography:

- Font size: 18–22 pt
- Font weight: Medium
- Colour: #FFFFFF
- Left aligned

Maintain sufficient vertical separation between the title and period label.

### 7.11 Horizontal divider

Add a thin horizontal divider below the reporting month or period.

Specifications:

- Colour: White
- Opacity: 20–30%
- Stroke width: 0.5–0.75 pt
- Width: Available content width within safe margins

The divider should separate the main visual composition from supporting report information.

### 7.12 Reporting metadata

Display supporting information in the lower portion of the cover.

Example:

REPORTING PERIOD

01 – 31 December 2026

COMPARISON PERIOD

01 – 30 November 2026

Prepared for Clinic Management

Generated: 09 December 2026, 2:42 PM

Use small uppercase labels and clear white values.

Metadata labels:

- Colour: #B7D3F2
- Font size: 8–9 pt
- Medium weight
- Increased letter spacing

Metadata values:

- Colour: #FFFFFF
- Font size: 10–12 pt
- Regular or medium weight

Supporting text:

- Colour: #D0E1F5
- Font size: 9–10 pt

Use a compact, well-spaced metadata group.

When metadata becomes longer, adjust the layout intelligently without overlapping the footer or title.

If the selected reporting period has not yet ended, include an appropriate data-through date or period-to-date indicator.

For example:

Reporting Period: 01–31 December 2026

Data through: 09 December 2026

This prevents incomplete monthly data from being presented as a completed month.

### 7.13 Confidentiality label

At the bottom-left corner of the cover, display:

CONFIDENTIAL BUSINESS REPORT

Specifications:

- Colour: #D0E1F5
- Font size: 7–8 pt
- Uppercase
- Moderate letter spacing
- Bottom offset: Approximately 18–20 mm

Maintain sufficient clearance from all metadata.

### 7.14 Cover page restrictions

The cover page must not contain:

- Page numbers
- Standard internal report headers
- Dashboard navigation
- KPI cards
- Data charts
- Large tables
- Stock photographs
- Unnecessary icons
- Browser URLs
- Browser-generated print headers
- White outer margins
- Unapproved branding

The cover must occupy exactly one A4 page.

It must always be followed by a page break before the report content begins.

### 7.15 Cover design hierarchy

From top to bottom:

1. Original clinic logo
2. Executive report category label
3. Orange vertical signature accent
4. Large report title
5. Selected reporting month or period
6. Thin horizontal divider
7. Dynamic reporting metadata
8. Prepared-for information
9. Confidentiality label

The blue curved vector graphics remain behind these elements throughout the page.

Maintain the approved Healthcare Signature appearance across every report type.

---

## 8. Internal Page Header and Footer

All internal report pages must contain a consistent header and footer.

### Header

- Original clinic logo on the upper left
- Report category on the upper right
- Selected reporting period
- Subtle horizontal divider
- Consistent alignment and spacing

Use the original standard clinic logo on white internal pages.

### Footer

- Clinic name
- Confidential business report designation
- Page X of Y
- Optional Powered by crwdForce branding, if authorised
- Subtle dividing line

The cover counts towards the total physical PDF page count but does not display a page number.

The first internal page therefore displays Page 2 of Y.

Headers and footers must never overlap page content.

---

## 9. Internal Page-by-Page Report Design

Use the following structure for a comprehensive report.

Individual report exports should include only the cover and relevant report sections.

The page numbers below represent the intended section order, not a fixed pagination requirement.

### PAGE 1 — Healthcare Signature Cover

Use the approved cover design defined in Section 7.

Full-page navy-blue background with flowing blue curves, white typography, orange vertical accent, clinic logo, and dynamically generated report information.

### PAGE 2 — Executive Summary

Purpose:

Allow management to understand overall clinic performance within seconds.

Include:

- Page heading
- Reporting period
- Five primary KPI cards
- Performance summary
- Key observations
- Priority actions, where supported

Primary KPIs:

- New patients
- Returning patients
- Total appointments
- Completion rate
- No-show rate

Recommended layout:

- First row: Three KPI cards
- Second row: Two KPI cards
- Lower section: Key observations and management insights

Each KPI must show:

- Metric name
- Primary value
- Previous-period value, when available
- Valid comparison indicator
- Short contextual explanation

Use actual reporting data.

Do not fabricate insights.

### PAGE 3 — Patient Acquisition

Purpose:

Explain where new patients originate and how acquisition channels perform.

Include available metrics:

- Total new patients
- Acquisition sources
- Source contribution
- Lead-to-patient conversion
- Previous-period comparison

Recommended layout:

- Top summary KPI
- Source distribution donut chart or horizontal bar chart
- Acquisition trend chart, when supported
- Detailed source breakdown table

Table columns:

- Acquisition source
- Patient count
- Percentage contribution
- Previous-period count
- Change

Sort acquisition sources by volume unless another meaningful order is required.

### PAGE 4 — Appointment Performance

Purpose:

Explain appointment activity, completion, booking behaviour and attendance.

Include:

- Total appointments
- Completed appointments
- Cancelled appointments
- No-show appointments
- Upcoming appointments, where relevant
- Completion rate
- Booking source

Recommended layout:

- Primary KPI grid
- Appointment status distribution chart
- Appointment trend chart
- Booking source breakdown
- Supporting observations

Show appointments booked from leads, front desk staff, and other recorded channels.

Clearly distinguish scheduled appointments from completed appointments.

### PAGE 5 — Mia Performance & Automation Impact

Purpose:

Present Mia's measurable contribution to messaging activity and operational efficiency.

Include:

- Chat replies Mia drafted
- Mia replies sent by staff
- Chats handed to staff
- After-hours messages
- Average reply time
- Estimated staff hours saved

Recommended layout:

- Six KPI cards in a two-column or three-column grid
- Messaging activity chart
- Response time trends, where available
- Operational efficiency summary
- Relevant methodology notes

Design this page using a white or lightly tinted background.

Do not reproduce the dashboard's large dark-blue Mia container.

Clearly distinguish:

- Drafted replies
- Sent replies
- Staff-assisted replies
- Estimated time savings

Do not present drafted replies as automatically sent messages.

If Mia is disconnected, show the accurate connection status and clarify the historical data coverage.

### PAGE 6 — Dentist & Chair Utilisation

Purpose:

Present available clinical capacity and operational utilisation.

Include:

- Overall utilisation
- Dentist utilisation
- Chair utilisation
- Available clinical hours
- Booked clinical hours
- Completed appointments per dentist, where available

Recommended layout:

- Capacity summary
- Dentist utilisation horizontal bars
- Chair utilisation horizontal bars
- Capacity versus booked hours chart
- Detailed utilisation table
- Operational observations

Table columns:

- Dentist name
- Specialisation
- Available hours
- Booked hours
- Utilisation percentage
- Utilisation status

Use existing utilisation calculations and thresholds.

Do not invent under-utilisation or over-utilisation thresholds.

### PAGE 7 — Services Performance

Purpose:

Present performance across clinic services and treatment categories.

Include available metrics:

- Most booked services
- Completed treatments
- Service demand
- Service-level conversion
- Revenue contribution, where available and authorised

Recommended layout:

- Service performance KPI summary
- Ranked horizontal bar chart
- Service comparison table
- Demand trend chart, where available
- Supporting management insights

Use existing service classifications.

Do not generate fabricated revenue figures.

### PAGE 8 — Analytics & Trends

Purpose:

Present meaningful changes in clinic performance over time.

Include available data:

- New patient trends
- Returning patient trends
- Appointment volume
- Completion rate trends
- No-show rate trends
- Acquisition performance

Use readable time-series charts.

Automatically adjust time granularity:

- Monthly: Daily or weekly
- Quarterly: Weekly or monthly
- Yearly: Monthly

Each chart should communicate one clear analytical insight.

Limit chart density to maintain readability.

Use continuation pages when necessary.

### PAGE 9 — Monthly COO Report

Design this section as an executive operations report.

Include available content under:

- Executive operational assessment
- Patient acquisition performance
- Appointment performance
- Clinical capacity
- Staff efficiency
- Operational opportunities
- Risks and concerns
- Recommended management actions

Use structured paragraphs, supporting metrics, charts, and concise insight blocks.

Separate verified observations from recommendations.

Do not generate unsupported business conclusions.

### PAGE 10 — crwdForce Consultant

Design this section as a premium consultancy report.

Include:

- Executive assessment
- Key findings
- Supporting evidence
- Business opportunities
- Operational recommendations
- Suggested priorities

Where supported, structure each recommendation using:

- Priority
- Observation
- Supporting data
- Recommended action
- Expected objective

Clearly distinguish AI-generated recommendations from verified clinic data.

Do not invent financial returns, guaranteed outcomes, or projected growth percentages.

### PAGE 11 — Ideal Patient Profile

Design this section as an aggregated audience and patient intelligence report.

Include available information:

- Patient demographics
- Age distribution
- Acquisition channels
- Service preferences
- Appointment behaviour
- Returning patient patterns
- Patient segmentation

Recommended chart types:

- Demographic horizontal bar charts
- Age distribution charts
- Service preference charts
- Segment comparison tables

Do not expose identifiable patient information, medical records, contact details, or private health information.

Apply appropriate privacy safeguards to small demographic groups.

Do not make unsupported assumptions about patient characteristics.

### FINAL PAGE — Management Action Plan

Include this section when meaningful recommendations are available.

Structure:

- Key finding
- Recommended action
- Priority
- Supporting evidence
- Suggested responsible department, where appropriate

Use a clean management action-plan table.

Conclude with:

- Reporting period
- Data-through date
- Data sources
- Report generation timestamp
- Relevant methodology notes
- Confidentiality statement

Do not generate this page solely to increase the report length.

---

## 10. KPI Card Design System

Create a reusable PDF-specific KPI component.

Every KPI card must support:

- Metric label
- Primary value
- Optional unit
- Previous-period value
- Absolute change
- Percentage change, where valid
- Supporting description
- Optional status indicator

### Visual design

- White or lightly tinted background
- Subtle border
- Consistent internal padding
- Left-aligned values
- Large primary numerical value
- Smaller descriptive label
- Supporting comparison text
- Consistent card heights within the same row

Avoid oversized icons, heavy shadows, and unnecessary decoration.

If the previous-period value is zero, do not calculate an infinite percentage increase.

Use an appropriate absolute comparison or label, such as:

New activity

No change

No comparison data

Distinguish zero, unavailable data, and not applicable.

---

## 11. Chart Design System

Create reusable PDF-compatible chart components.

All analytical charts must be generated from actual report data.

### Supported chart types

- Line charts
- Horizontal bar charts
- Vertical bar charts
- Grouped bar charts
- Stacked bar charts
- Donut charts
- Utilisation progress bars

### Chart presentation standards

- White or transparent background
- Subtle gridlines
- Consistent colour mapping
- Accurate scales
- Readable axis labels
- Clear legends
- Meaningful data labels
- Consistent numerical formatting
- Adequate spacing around chart elements
- Clear chart titles
- Supporting captions when useful

Use vector SVG rendering where possible.

If rasterisation is necessary, use sufficiently high-resolution output suitable for print, targeting 300 DPI at the intended physical display size.

### Chart restrictions

- No 3D charts
- No decorative gradients
- No excessive pie charts
- No overlapping labels
- No misleading scales
- No unnecessary legends
- No clipped axis labels
- No chart splitting across pages
- No dependence on hover interactions or tooltips

All essential chart information must be visible in the exported document.

Keep percentage-based utilisation charts on an appropriate, consistent scale.

Do not visually exaggerate small percentage values.

---

## 12. Table Design System

Create a consistent, professional table component.

### Table appearance

- Lightly tinted header background
- Semibold column headings
- Subtle horizontal row separators
- Comfortable cell padding
- Left-aligned descriptive text
- Right-aligned numerical values
- Consistent decimal precision
- Appropriate column widths
- Automatic text wrapping
- Optional subtle alternating row backgrounds

Avoid unnecessary vertical gridlines.

### Table pagination

- Do not split ordinary table rows across pages.
- Repeat table headers on continuation pages.
- Keep headings together with the first rows.
- Use consistent column widths across continuation pages.
- Automatically paginate large datasets.
- Use landscape orientation only when genuinely necessary.

For exceptionally long cell content, use an intentional continuation layout rather than clipping or excessively reducing the font size.

---

## 13. Insight and Recommendation Components

Create separate reusable components for:

- Key observations
- Operational insights
- Risks and concerns
- Recommendations
- Methodology notes
- Management priorities

Use a restrained design:

- Light neutral background where appropriate
- Small blue accent line
- Clear heading
- Readable body text
- Consistent internal spacing

Do not use excessively colourful containers.

Clearly distinguish factual data, analytical interpretation, and AI-generated recommendations.

All insights must remain traceable to existing report data or existing consultant outputs.

---

## 14. Intelligent Pagination and Page Layout Engine

Implement a reliable PDF pagination system.

The rendering engine must calculate available page space before placing components.

### Pagination requirements

- Prevent clipped content.
- Prevent overlapping elements.
- Keep section headings with their content.
- Keep KPI cards intact.
- Keep charts and chart captions together.
- Keep table rows intact where possible.
- Repeat table headers on continuation pages.
- Prevent orphaned headings.
- Avoid unnecessary empty pages.
- Avoid excessive blank spaces.
- Insert appropriate page breaks between major sections.
- Reserve header and footer space.
- Maintain consistent margins.

If a section exceeds the available page area, generate a continuation page.

Example:

Patient Acquisition — Continued

Never force an arbitrary fixed number of pages by shrinking content.

The report should expand or contract according to actual data volume.

Do not create an entire page for a small amount of content when compatible sections can be combined without compromising readability.

The approved cover must always remain a separate, single page.

---

## 15. Dynamic Content and Empty States

Handle reporting scenarios including:

- No appointments
- No new patients
- No returning patients
- No comparison data
- Missing service information
- Mia disconnected
- Incomplete reporting periods
- Long clinic names
- Long dentist names
- Large datasets
- Extremely small percentages
- Zero utilisation
- Unavailable financial information

Use professional empty-state messages.

Examples:

“No appointment activity was recorded during the selected reporting period.”

“Previous-period comparison is unavailable.”

“Insufficient data is available to identify a reliable trend.”

Do not render:

- NaN
- Infinity
- Undefined
- Null values as text
- Broken charts
- Empty chart containers
- Misleading percentage comparisons

For incomplete reporting periods, clearly identify period-to-date data.

Do not present incomplete data as a completed month, quarter, or year.

For small datasets, include suitable context and avoid overstating performance trends.

---

## 16. Technical Architecture

First inspect the existing application architecture.

Identify:

- Frontend framework
- Backend framework
- Existing PDF generation library
- Existing charting library
- Reporting data sources
- Data filtering logic
- Date-range calculations
- Comparison calculations
- User authentication
- Role-based permissions
- Existing export workflow
- Existing clinic branding assets

Reuse the existing application architecture where technically appropriate.

Do not introduce a new PDF generation dependency unnecessarily.

### Suggested component architecture

Create a dedicated PDF reporting layer with reusable components.

- ReportDocument
- ReportCoverHealthcareSignature
- ReportPage
- ReportHeader
- ReportFooter
- ReportSection
- ReportKpiCard
- ReportKpiGrid
- ReportChart
- ReportBarChart
- ReportLineChart
- ReportDonutChart
- ReportUtilisationBar
- ReportTable
- ReportInsight
- ReportRecommendation
- ReportEmptyState
- ReportActionPlan
- ReportMethodology
- ReportPagination

These component names are suggested. Follow existing project naming conventions.

### Separate responsibilities

Maintain clear separation between:

1. Data retrieval
2. Existing metric calculations
3. Report data normalisation
4. Report formatting
5. Design tokens
6. Visual components
7. Pagination
8. PDF rendering
9. File download

Do not duplicate existing business logic.

### Design tokens

Centralise all PDF-specific settings:

- Colours
- Typography
- Spacing
- Margins
- Border styles
- Chart palettes
- Page dimensions
- Cover design geometry
- Header and footer styles

Future report sections should automatically inherit the same design system.

---

## 17. PDF Rendering Requirements

If the application uses browser-based PDF rendering:

- Create a dedicated report layout.
- Use print-specific CSS.
- Configure A4 page dimensions.
- Apply zero outer page margins to the cover.
- Apply internal margins through the report page layout.
- Enable background graphic printing.
- Disable browser-generated headers and footers.
- Ensure all fonts and charts have finished rendering.
- Prevent premature PDF generation.
- Apply appropriate page-break rules.

If supported by the rendering engine, use print settings equivalent to:

- A4 format
- Print background enabled
- CSS page size preferred
- Browser headers and footers disabled

For CSS rendering, use appropriate page-break and break-inside rules.

Do not assume CSS pagination rules alone guarantee a correct result. Visually validate the actual generated PDF.

If the application uses a programmatic PDF rendering library:

- Implement the equivalent design using native page primitives.
- Use vector shapes for the cover.
- Embed fonts.
- Measure text and components before placement.
- Implement controlled page breaks.
- Render accurate charts.
- Maintain consistent coordinate calculations.

If the selected library does not support gradients, reproduce the approved curved design using compatible vector fills or a high-resolution decorative background asset.

Do not flatten text, tables, or the entire document into images.

---

## 18. Data Accuracy and Security

The PDF must reflect the exact report context selected by the user.

Requirements:

- Preserve the selected date range.
- Preserve active filters.
- Preserve applicable comparison periods.
- Respect the configured clinic timezone.
- Use existing reporting metric definitions.
- Preserve financial and statistical precision.
- Respect user permissions.
- Prevent cross-clinic data exposure.
- Avoid unnecessary identifiable patient information.
- Generate the report from a consistent data snapshot.
- Clearly identify estimated metrics.
- Distinguish missing data from zero values.

Do not introduce new reporting calculations without validating them against the existing system.

Do not expose sensitive clinic or patient data through unauthorised exports, public temporary URLs, or inappropriate application logs.

---

## 19. Download PDF Functionality

Integrate the redesigned report with the existing Download PDF button.

The existing button should generate the appropriate PDF according to the currently selected report section, period, and filters.

Where appropriate, support:

- Export current report section
- Export comprehensive report

Do not unnecessarily complicate the existing export workflow.

### File naming

Use meaningful dynamic filenames.

Examples:

iSmile_Overview_December_2026.pdf

iSmile_Analytics_December_2026.pdf

iSmile_Monthly_COO_Report_December_2026.pdf

iSmile_Quarterly_Performance_Q4_2026.pdf

iSmile_Annual_Performance_2026.pdf

Use the selected clinic name rather than hardcoding iSmile where multiple clinic organisations are supported.

### Export experience

- Clear loading state
- Prevent duplicate export requests
- Accurate generation status
- Proper download handling
- Clear error messages
- Reliable completion handling

Do not silently generate incomplete or broken PDFs.

---

## 20. Quality Assurance and Visual Regression Testing

Generate representative PDF files using different reporting scenarios.

### Required test scenarios

- Empty datasets
- Small datasets
- Medium datasets
- Large datasets
- Monthly reports
- Quarterly reports
- Yearly reports
- Active filters
- Missing comparison data
- Incomplete reporting periods
- Long report titles
- Long clinic names
- Long text content
- Multiple-page tables
- Different reporting sections
- Different user permissions
- Mia disconnected

### Cover page validation

Verify:

- Full-page blue background.
- No unwanted white margins.
- Correct Healthcare Signature curved elements.
- Correct blue gradient or approved vector equivalent.
- Correct orange vertical accent.
- Actual clinic logo.
- Correct logo proportions.
- Clear white typography.
- Correct report title.
- Accurate reporting period.
- Accurate metadata.
- Correct confidentiality label.
- No visible page number.
- No standard internal header or footer.
- Exactly one cover page.
- No overlap between title and graphical elements.

### Internal page validation

Verify:

- Consistent margins.
- Consistent typography.
- Consistent headers and footers.
- Accurate page numbering.
- No clipped text.
- No overlapping elements.
- No broken charts.
- No incorrectly split tables.
- No missing fonts.
- No distorted logos.
- No unnecessary blank pages.
- No oversized empty spaces.
- No incorrect numerical calculations.
- No unauthorised data exposure.

### Visual inspection

Render the generated PDF pages into preview images for internal visual inspection.

Review every page at normal viewing size and print scale.

Inspect:

- Alignment
- Typography
- Spacing
- Chart readability
- Table readability
- Pagination
- Branding consistency
- Overall visual quality

Resolve visual defects before considering the implementation complete.

---

## 21. Implementation Sequence

Follow this sequence:

1. Inspect the existing reporting module.
2. Inspect the current PDF generation implementation.
3. Identify existing reporting data and calculation logic.
4. Identify current export limitations.
5. Establish shared PDF design tokens.
6. Implement the approved Healthcare Signature cover.
7. Implement the reusable page header and footer.
8. Build the KPI component system.
9. Build reusable chart components.
10. Build reusable table components.
11. Build insight and recommendation components.
12. Implement the page layout engine.
13. Implement dynamic pagination.
14. Integrate existing reporting data.
15. Implement section-specific report layouts.
16. Integrate the existing Download PDF button.
17. Generate sample reports.
18. Visually inspect every generated page.
19. Resolve layout and rendering defects.
20. Validate data accuracy and security.
21. Complete regression testing.

Do not stop after producing a design proposal.

Implement and validate the actual working functionality.

---

## 22. Required Implementation Deliverables

Provide:

- Working PDF generation functionality
- Approved Healthcare Signature cover component
- Shared PDF design tokens
- Reusable PDF layout components
- Reusable chart components
- Reusable table components
- Dynamic pagination
- Section-specific report templates
- Integration with existing Download PDF functionality
- Representative generated sample PDFs
- Test results
- Summary of modified files
- Summary of technical decisions
- Known limitations, if any

Use representative test data for development previews.

Do not replace or alter production reporting data.

---

## 23. Final Acceptance Criteria

The implementation is complete only when:

- Every PDF begins with the approved Healthcare Signature cover.
- The cover has a full-page blue background.
- The approved flowing curved design is preserved.
- The orange vertical title accent is present.
- The actual clinic logo is used.
- Cover information is dynamically generated.
- Internal pages use clean white backgrounds.
- Typography is consistent and readable.
- Spacing and alignment are professionally designed.
- Charts are accurate and readable.
- Tables are properly formatted.
- Pagination adapts intelligently to available content.
- Reporting data matches the existing CRM.
- Selected periods and filters are respected.
- Estimated metrics are clearly identified.
- Existing permissions remain intact.
- All reporting sections can be exported.
- Existing dashboard functionality remains operational.
- The exported document is suitable for clinic owners, management, and business stakeholders.

### Final Design Principle

The generated PDF must feel like a professionally prepared executive healthcare business report, not a software dashboard converted into a document.

The Healthcare Signature cover establishes the premium brand identity.

The internal pages communicate data through precise typography, intelligent spacing, professional charts, structured tables, and meaningful management insights.

Prioritise readability, consistency, accuracy, security, and premium presentation throughout the implementation.