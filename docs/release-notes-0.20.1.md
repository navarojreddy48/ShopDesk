# ShopDesk 0.20.1 release notes

[Return to the project overview](../README.md)

This release acts on the review of the 0.20.0 bill samples. Calculations, saved entries and the database format are unchanged. Install it over 0.18.0 or later. The notes for [0.20.0](release-notes-0.20.0.md) still apply.

## Changed

- **Shop contacts.** Both shop mobile numbers from Business details print on every bill, copy, credit note, receipt and cancellation record. A bill shows a reminder on screen, not on paper, when a number is missing.
- **Discounts.** When a bill has a whole-bill discount, each item shows its own discount as **Item** and its share of the bill discount as **Bill**. The amounts were already correct.
- **Status date.** A bill with a later payment, return or cancellation shows its status with the date of printing and the related document numbers.
- **Cancelled bills** are marked **CANCELLED · DO NOT PAY** when you print them.
- **Page numbers** on A4 and A5 pages are further from the paper edge.
