# ShopDesk desktop UI audit

Started 23 December 2026, finished 24 December 2026. Desktop only. All testing used made-up data in temporary profiles. The live ShopDesk records were not opened.

**Result: the desktop interface is ready for daily trial use. ShopDesk as a whole is still NOT PRODUCTION READY for official billing**, because items outside the interface are still open.

## 1–4. Totals

| Measure | Count |
|---|---|
| Pages inspected | 38: setup, sign-in, year choice, dashboard and 34 modules |
| Distinct screens captured, including tabs and expanded sections | 79 at each of five sizes |
| Further states opened (menus, dialogs, errors, reviews, details) | 56 |
| Components | 67 in 35 source files |
| Issues identified | 48 |
| Fixed and verified | 47 |
| Fixed but unverified | 0 |
| Unresolved | 1 (low) |
| Blocked | 0 issues; section 11 lists checks that could not be run |

"Verified" means the finished result was rendered and inspected or measured, not only that the code changed.

## 5. Desktop resolution results

| Size | Screens | Console errors | Layout defects left |
|---|---|---|---|
| 1280 × 720 | 79 | 0 | 0 |
| 1366 × 768 | 79 | 0 | 0 |
| 1920 × 1080 | 79 | 0 | 0 |
| 2560 × 1440 | 79 | 0 | 0 |
| 3840 × 2160 | 79 | 0 | 0 |

- The checker looks for page overflow, sideways scrolling, clipped or overlapping content, text under 12px, low contrast, small buttons and unlabelled controls.
- It reports one unnamed button on Products at 1280 and 1366. This is a false alarm: all 40 cards were checked and every button has a name. The browser had not yet drawn an off-screen card.
- After the five-size capture, one spacing rule was added (issue 48). It was recaptured at 1366 only, where 90 of 91 images were identical and the other was the intended change.
- The interaction walkthrough ran at 1280, 1366 and 3840. The 2560 size was checked through page captures only.

## Issue register

All are **fixed and verified** unless marked.

### Layout and alignment
| # | Issue | Where |
|---|---|---|
| 1 | Page widths differed between modules (1440, 1500, 1580px) | All modules |
| 2 | Pages were tiny in wide margins on large monitors | 2560 and 3840 |
| 3 | Headings and their buttons were misaligned | Several modules |
| 4 | No space after tables or between form sections | Reports, Cash book, GST |
| 5 | Double gap between panels | Backups |
| 6 | Misaligned icons | Dashboard |
| 7 | Year form fields and button out of line | Business |
| 8 | A second scroll area cut cards in half | Customers, Suppliers |
| 9 | Grand Total out of line with the other totals | Point of sale |
| 10 | Large empty area beside the form | My password |
| 11 | Background colour differed between page and body | All modules |
| 12 | Contact list wider than its card | Party Name Master at 1280 |
| 13 | Bill lines showed through above the fixed table header | Sales entry |
| 14 | "Previous ₹" price cut off beside the suggested price | Purchases at 1280 |
| 15 | Totals and Save scrolled out of reach on longer bills | Sales, Purchases |
| 16 | Labels wrapped beside their amounts in the sale review | Sales entry |

### Typography and readability
| # | Issue | Where |
|---|---|---|
| 17 | Words and headings broke in the middle | Tables, cards, buttons |
| 18 | Text smaller than 12px | Dashboard and entry screens |
| 19 | Low contrast on secondary text | Tinted panels |
| 20 | Section headings competed with the page title | All modules |
| 21 | Dates appeared in several formats | All modules |
| 22 | Recorded times used slashes while dates used hyphens | Activity, Backups, Inventory |
| 23 | Paragraphs ended with a single stray word | Long notes |
| 24 | Stock review said "FY 2026" instead of 2026–2027 | Inventory |

### Consistency
| # | Issue | Where |
|---|---|---|
| 25 | Four different main button colours | All modules |
| 26 | Three different tab styles | Reports, Cash book, Inventory, GST |
| 27 | Row buttons as heavy as the main action | Lists |
| 28 | On/off filters looked like plain text | Lists |
| 29 | Random colours on summary figures | Metrics |
| 30 | Text columns right-aligned, amounts not | Tables |
| 31 | Amounts ran into the next text column | Tables |
| 32 | Figures right-aligned inside cards | Customers, Suppliers, Products |
| 33 | "Previous" paired with "Next page" | Paged lists |

### Interaction
| # | Issue | Where |
|---|---|---|
| 34 | Success messages appeared off-screen after scrolling | All modules |
| 35 | Returning from a record lost the page and scroll position | Sales, Purchases, GST |
| 36 | Collect opened its form out of sight | Village collections |
| 37 | The Vouchers tab removed the other tabs | Cash book |
| 38 | Review buttons were piled up under the table | GST purchase register |
| 39 | Search accepted dates only as YYYY-MM-DD | History, Activity |
| 40 | Keyboard focus was lost after closing a dialog | Purchases, Print preview |
| 41 | Two fields had no label | Village and stock search |
| 42 | Back button's spoken name did not match its text | All modules |
| 43 | Very small buttons (21–22px high) | Dashboard |
| 44 | Empty lists showed bare column headings | Expenses, Day book, stock tabs |

### Other
| # | Issue | Where |
|---|---|---|
| 45 | **Prints and PDFs had cream-tinted page margins** | All printed documents |
| 46 | 59 unused style selectors | Stylesheet |
| 47 | Year is written both "2026–27" and "2026–2027" | **Unresolved, low.** Both are correct. Bill references depend on the short form |
| 48 | "Remove stock" sat tight against the next field | Inventory |

## 6. Typography improvements
The minimum text size is 12px, contrast is at least 4.5:1, and page titles (24px) stand above section headings (19px). No text was reduced to make a layout fit.

## 7. Layout corrections
There is one page width and one spacing scale. Large monitors enlarge the whole interface by 1.25 (from 2200px wide) or 1.75 (from 3200px) instead of stretching it.

## 8. Interaction fixes
Issues 34–44. Also checked:
- keyboard-only sign-in, Ctrl+K search, and Escape on menus and dialogs
- a visible focus outline on every control reached on 12 pages
- no focused field hidden behind the fixed totals bar
- paging through 150 bills

## 9. Performance
Unused styles were removed. A pixel comparison of the screens before and after showed no unintended change. No speed improvement is claimed: bundle size is essentially unchanged, and the large PDF viewer still loads only when a preview is opened.

## 10. Build and regression results

| Check | Result |
|---|---|
| Type check and production build | Pass |
| Automated tests | 129 of 129 pass |
| Screen workflow test | Pass |
| Desktop app test, including sign-in, billing, drafts and restart | Pass |
| Desktop app test with PDF output | Pass |
| Year-opening test | Pass |
| Dashboard widths and performance pages | Pass |

All of these passed on the final build.

Some existing tests were updated to expect the new date format, the new Back label and the Cash book tabs. One check was added: closing the print preview returns focus to Print.

## 11. Remaining issues and checks not run
- Issue 47, year wording.
- No physical printer was used. PDF and preview output were checked.
- Real records were not opened, so unusually long real names were not seen.
- No screen reader test and no Windows display-scaling test (125%, 150%).
- Legacy records and Migration preview were inspected visually only in their empty state.
- At 1280 × 720, bills with several lines still need scrolling. The totals and Save button stay visible.

## 12. Production-readiness assessment
The desktop interface is consistent and its main workflows are tested. Official billing still needs a signed installer, accountant approval, real opening balances, and printer and payment tests, among other items.

### Visible changes to expect
- Dates show as DD-MM-YYYY on screen **and in Excel exports**. A spreadsheet that reads the old YYYY-MM-DD text needs adjusting. Stored data is unchanged.
- Drafts held before this update show their saved time in the old style until saved again.
