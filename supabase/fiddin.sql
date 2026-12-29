-- FIDDIN's own details. Run once, after the two migrations and after both logins exist.
-- For another company, skip this file: the app asks for these on first open.
-- Put the two real login emails in place of the examples before running.
select books.add_member('hayat@example.com', 'HAYAT');
select books.add_member('sumon@example.com', 'SUMON');
select books.onboard('{
  "company_name": "FIDDIN", "currency": "৳", "number_style": "lakh", "accent": "#006a4e",
  "owners": [{"name": "HAYAT", "share": "50"}, {"name": "SUMON", "share": "50"}],
  "businesses": [{"name": "Amar Ghor", "code": "AG", "color": "#1f4e8c"}, {"name": "Sourcing Hub", "code": "SH", "color": "#b0431a"}, {"name": "Single Products", "code": "SP", "color": "#5b3a8e"}]
}');
