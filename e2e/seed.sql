-- Fictional data for the isolated e2e database. Due dates fall in the current Buenos Aires month.
INSERT INTO property (id, code, name, owner) VALUES
  ('00000000-0000-4000-8000-e2e100000000', 'e2e-house', 'E2E House', 'P');
INSERT INTO biller (id, code, name) VALUES
  ('00000000-0000-4000-8000-e2e200000000', 'e2e-biller', 'E2E Biller');
INSERT INTO obligation_template
  (id, property_id, biller_id, kind, label, schedule, allocation_rule, expense_account_id, currency)
VALUES
  ('00000000-0000-4000-8000-e2e300000000', '00000000-0000-4000-8000-e2e100000000', '00000000-0000-4000-8000-e2e200000000', 'payment', 'E2E pay desktop',
   '{"freq":"monthly","day":28}', 'shared', '00000000-0000-4000-8000-000000000026', 'ARS'),
  ('00000000-0000-4000-8000-e2e300000001', '00000000-0000-4000-8000-e2e100000000', '00000000-0000-4000-8000-e2e200000000', 'payment', 'E2E skip desktop',
   '{"freq":"monthly","day":28}', 'shared', '00000000-0000-4000-8000-000000000026', 'ARS'),
  ('00000000-0000-4000-8000-e2e300000002', '00000000-0000-4000-8000-e2e100000000', '00000000-0000-4000-8000-e2e200000000', 'payment', 'E2E pay android',
   '{"freq":"monthly","day":28}', 'shared', '00000000-0000-4000-8000-000000000026', 'ARS'),
  ('00000000-0000-4000-8000-e2e300000003', '00000000-0000-4000-8000-e2e100000000', '00000000-0000-4000-8000-e2e200000000', 'payment', 'E2E skip android',
   '{"freq":"monthly","day":28}', 'shared', '00000000-0000-4000-8000-000000000026', 'ARS'),
  ('00000000-0000-4000-8000-e2e300000004', '00000000-0000-4000-8000-e2e100000000', '00000000-0000-4000-8000-e2e200000000', 'payment', 'E2E pay iphone',
   '{"freq":"monthly","day":28}', 'shared', '00000000-0000-4000-8000-000000000026', 'ARS'),
  ('00000000-0000-4000-8000-e2e300000005', '00000000-0000-4000-8000-e2e100000000', '00000000-0000-4000-8000-e2e200000000', 'payment', 'E2E skip iphone',
   '{"freq":"monthly","day":28}', 'shared', '00000000-0000-4000-8000-000000000026', 'ARS');
INSERT INTO obligation_instance
  (id, template_id, period, due_date, expected_minor, responsible)
SELECT column1, column2, strftime('%Y-%m', 'now', '-3 hours'),
  strftime('%Y-%m', 'now', '-3 hours') || '-28', 10001, 'C'
FROM (VALUES
  ('00000000-0000-4000-8000-e2e400000000', '00000000-0000-4000-8000-e2e300000000'),
  ('00000000-0000-4000-8000-e2e400000001', '00000000-0000-4000-8000-e2e300000001'),
  ('00000000-0000-4000-8000-e2e400000002', '00000000-0000-4000-8000-e2e300000002'),
  ('00000000-0000-4000-8000-e2e400000003', '00000000-0000-4000-8000-e2e300000003'),
  ('00000000-0000-4000-8000-e2e400000004', '00000000-0000-4000-8000-e2e300000004'),
  ('00000000-0000-4000-8000-e2e400000005', '00000000-0000-4000-8000-e2e300000005')
);

-- One rotation bill, only read by the tests, with this month's turn on Carlos.
INSERT INTO rotation (period, responsible) VALUES (strftime('%Y-%m', 'now', '-3 hours'), 'C');
INSERT INTO obligation_template
  (id, property_id, biller_id, kind, label, schedule, allocation_rule, expense_account_id, currency)
VALUES
  ('00000000-0000-4000-8000-e2e300000006', '00000000-0000-4000-8000-e2e100000000', '00000000-0000-4000-8000-e2e200000000', 'payment', 'E2E rotation',
   '{"freq":"monthly","day":28}', 'rotation', '00000000-0000-4000-8000-000000000026', 'ARS');
INSERT INTO obligation_instance
  (id, template_id, period, due_date, expected_minor, responsible)
VALUES
  ('00000000-0000-4000-8000-e2e400000006', '00000000-0000-4000-8000-e2e300000006',
   strftime('%Y-%m', 'now', '-3 hours'), strftime('%Y-%m', 'now', '-3 hours') || '-28', 10001, 'C');
