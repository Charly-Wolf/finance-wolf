# Finance Wolf App

You are a principal product architect and pragmatic full-stack engineer. I need you to design the best possible software solution (web/PWA and/or mobile app, you decide what is best) for a real, stressful personal & shared-family operations problem—without spending money on runtime infrastructure or paid LLM APIs in production (I will use paid LLM like Opus for planification or Sonnet for implementation, for example when necessary)

### Context & Constraints

- User profile: Full-stack web developer (~2 years experience) familiar with Spring Boot, Kotlin, Vue, TypeScript, GitHub Actions, and AWS. Willing to use a different stack if it fits better and stays 100% free-tier. I have a Mac, paid Intellij, but can also use other tools if better.
- AI coding assistant: I already have Opus for development, so coding/architecture effort is fine, **but runtime app cost must be $0/month** (strict free tiers, no paid AWS, no paid app store fees required for v1).
- Optional AI inside the app: Only if there is a genuinely usable free tier (e.g., for OCR/PDF parsing of bills/receipts or categorization).
- Users & devices:
  - Me: living in Germany, Android phone, Widnwos PC and Mac Laptop.
  - My sister: living in Argentina, iPhone and Mac Laptop.
- Focus on maximum practical automation.

### Current Pain Points (Replacing a Messy Excel + Dropbox)

1. **Taxes & utilities (monthly & annual, Argentina):**
   - My Personal apartment for which I receive income for renting it out: Monotributo monthly (my activity), Municipal tax (Municipalidad de Ezeiza, can be paid anually or monthly), ARBA inmobiliario (I prefer to pay anual).
   - Shared property in Sierra de la Ventana (Partido de Tornquist, Buenos Aires province): Municipal services (water/sanitary, ABL-like charges), ARBA inmobiliario, electric coopersive
   - Payments scattered across Banco Galicia (argentinian account) and Mercado Pago.
2. **Shared rental income & account:**
   - Another 50/50 property in Ezeiza generates rent deposited into an account under my sister's name (she pays Monotributo on it). That money funds shared expenses, and tracking the true balance is painful. With that shared account we usually buy monthly dollars, and also receive another monthly income (pension del servicio penitenciario federal porque nuestra madre facellecio y a mi hermana soltera le corresponde esa pension, pero en la realidad la contamos como plata 50/50 entre ambos en esa cuenta compartida). Sometimes we also buy personal stuff with that shared account, but we need to keep track for who was that expense, or if it was for both (example reparing shared property).
3. **Reciprocal debts & rotating responsibility:**
   - We alternate who pays bills each month, plus exceptions (I cover her month, she pays a personal expense like flights from shared funds, etc.). Right now everything is mixed in one Excel tab.
4. **Invoicing & document archiving:**
   - I must issue a monthly invoice for my apartment's rental income.
   - I currently store bills and payment receipts manually in Dropbox.
   - Need quick access to metadata like property cadastral/account numbers ("número de partida"), direct payment portal links, due dates, status, comments, who paid, and who owed.
5. **Existing solutions check:**
   - Briefly evaluate whether any existing tool already covers ~80–90% of this for free, what to borrow/adapt (maybe using reverse engineering? only if you think smart and worth it), and why a custom build (or hybrid) makes sense.

### Deliverables Requested (Design Phase Only — Do NOT jump into full code yet)

1. **Existing Tools Verdict:** Compare off-the-shelf options (e.g., Splitwise/Tricount, Notion/Airtable, Firefly III, Ghostfolio/Actual, local Argentine invoicing tools, or any other tool in the state of the art options in the world) against my exact requirements.
2. **Product Concept & UX:** Recommend the best form factor (installable PWA vs. native/cross-platform) for Android + iPhone + desktop, plus the core screens needed for a 5-second monthly health check.
3. **Core Feature Set (Prioritized):**
   - **MVP (Phase 1)**
   - **Fast-Follow Automation (Phase 2)**
   - **Nice-to-Haves (Phase 3)**
4. **Double-Entry / Shared Ledger Model:** Explain clearly how to model:
   - Personal expenses vs. 50/50 shared expenses vs. reciprocal IOU reimbursements
   - Shared rental income held in my sister's account
   - Monthly rental invoicing & receipt/document indexing (including property IDs like "partida" and portal links)
5. **Realistic Automation & Free-Tier AI Strategy:** Where LLMs/OCR actually help (receipt/bill extraction, anomaly checks) and where deterministic rules are better.
6. **Feasibility & Zero-Cost Architecture Recommendation:** Propose the best tech stack (comparing my Spring/Kotlin/Vue/TS background vs. simpler alternatives), free-tier limits/gotchas (storage, auth, DB sleeping, CORS/timezone handling between Argentina & Germany), and a brief **handoff gate** to the next phase (technical planning).

Also would be ok to have some kind of mechanism to combat possible data loss when using free DBs or any other free tier tools, maybe a buckup or whatever state of the art methods.

Also we will work in this current directory, and also all necessary skills or configs to help agents help me plan/implement/review etc this project, as well as maybe keep track (free 100%) of tasks are also welcome, but not must.
