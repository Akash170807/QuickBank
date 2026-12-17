USE quickbank;

-- BCrypt sample hashes for demo accounts (simulated environment only)
INSERT INTO users (full_name, email, password_hash, phone, address, role, status) VALUES
('Alex Morgan', 'alex.morgan@quickbank.io', '$2a$10$7EqJtq98hPqEX7fNZaFWoOhi5L6Z1P1vQz3t3vU8J6e4q0p7zM7W6', '+1 (415) 890-2418', '540 Howard Street, San Francisco, CA 94105', 'CUSTOMER', 'ACTIVE'),
('Priya Nair', 'priya.nair@quickbank.io', '$2a$10$7EqJtq98hPqEX7fNZaFWoOhi5L6Z1P1vQz3t3vU8J6e4q0p7zM7W6', '+1 (212) 604-9132', '210 Mercer Street, New York, NY 10012', 'CUSTOMER', 'ACTIVE'),
('Marcus Chen', 'marcus.chen@quickbank.io', '$2a$10$7EqJtq98hPqEX7fNZaFWoOhi5L6Z1P1vQz3t3vU8J6e4q0p7zM7W6', '+1 (206) 741-5509', '1201 Third Avenue, Seattle, WA 98101', 'CUSTOMER', 'ACTIVE'),
('Sophia Alvarez', 'sophia.alvarez@quickbank.io', '$2a$10$7EqJtq98hPqEX7fNZaFWoOhi5L6Z1P1vQz3t3vU8J6e4q0p7zM7W6', '+1 (305) 742-8810', '820 Brickell Key Drive, Apt 14B, Miami, FL 33131', 'CUSTOMER', 'ACTIVE'),
('Liam O''Connor', 'liam.oconnor@quickbank.io', '$2a$10$7EqJtq98hPqEX7fNZaFWoOhi5L6Z1P1vQz3t3vU8J6e4q0p7zM7W6', '+1 (617) 491-2204', '145 Newbury Street, Suite 4, Boston, MA 02116', 'CUSTOMER', 'ACTIVE'),
('Amara Okafor', 'amara.okafor@quickbank.io', '$2a$10$7EqJtq98hPqEX7fNZaFWoOhi5L6Z1P1vQz3t3vU8J6e4q0p7zM7W6', '+1 (512) 638-4471', '401 Congress Avenue, Floor 9, Austin, TX 78701', 'CUSTOMER', 'ACTIVE'),
('Noah Lindqvist', 'noah.lindqvist@quickbank.io', '$2a$10$7EqJtq98hPqEX7fNZaFWoOhi5L6Z1P1vQz3t3vU8J6e4q0p7zM7W6', '+1 (312) 809-1156', '233 South Wacker Drive, Chicago, IL 60606', 'CUSTOMER', 'ACTIVE'),
('Elena Vance', 'admin@quickbank.io', '$2a$10$7EqJtq98hPqEX7fNZaFWoOhi5L6Z1P1vQz3t3vU8J6e4q0p7zM7W6', '+1 (415) 555-0100', 'QuickBank Operations Center, San Francisco, CA', 'ADMIN', 'ACTIVE');

INSERT INTO accounts (user_id, account_number, account_type, balance, available_balance, daily_limit, daily_transferred, last_transfer_date, currency, status) VALUES
(1, 'QB-1001-4829-01', 'CHECKING', 24850.00, 24850.00, 10000.00, 1250.00, CURDATE(), 'INR', 'ACTIVE'),
(2, 'QB-1002-7391-04', 'CHECKING', 18420.50, 18420.50, 10000.00, 0.00, CURDATE(), 'INR', 'ACTIVE'),
(3, 'QB-1003-9154-08', 'SAVINGS', 42190.00, 42190.00, 15000.00, 0.00, CURDATE(), 'INR', 'ACTIVE'),
(4, 'QB-1004-6182-03', 'SAVINGS', 31640.75, 31640.75, 15000.00, 450.00, CURDATE(), 'INR', 'ACTIVE'),
(5, 'QB-1005-3947-12', 'CHECKING', 9875.20, 9875.20, 8000.00, 320.00, CURDATE(), 'INR', 'ACTIVE'),
(6, 'QB-1006-8503-19', 'CHECKING', 27310.00, 27310.00, 12000.00, 0.00, CURDATE(), 'INR', 'ACTIVE'),
(7, 'QB-1007-2468-05', 'SAVINGS', 54920.40, 54920.40, 20000.00, 0.00, CURDATE(), 'INR', 'ACTIVE'),
(8, 'QB-0000-0001-00', 'OPERATIONS', 0.00, 0.00, 0.00, 0.00, CURDATE(), 'INR', 'ACTIVE');

INSERT INTO transactions (transaction_ref, sender_account_id, receiver_account_id, sender_account_number, receiver_account_number, amount, type, status, description, failure_reason) VALUES
('TXN-202612-884101', NULL, 1, 'EXTERNAL-ACH', 'QB-1001-4829-01', 6200.00, 'DEPOSIT', 'SUCCESS', 'Monthly Payroll Direct Deposit', ''),
('TXN-202612-884102', 1, 2, 'QB-1001-4829-01', 'QB-1002-7391-04', 1450.00, 'TRANSFER', 'SUCCESS', 'Shared Studio Rent & Utilities', ''),
('TXN-202612-884109', 1, 2, 'QB-1001-4829-01', 'QB-1002-7391-04', 11200.00, 'TRANSFER', 'FAILED', 'Large Equipment Wire Transfer', 'Daily transfer limit (₹10,000.00) exceeded'),
('TXN-202612-884205', 4, 1, 'QB-1004-6182-03', 'QB-1001-4829-01', 975.00, 'TRANSFER', 'SUCCESS', 'Analytics Dashboard Licensing Share', ''),
('TXN-202612-884210', 4, 6, 'QB-1004-6182-03', 'QB-1006-8503-19', 29500.00, 'TRANSFER', 'FAILED', 'Commercial Real Estate Escrow Wire', 'Single transfer exceeds ₹25,000.00 automated security screening limit.'),
('TXN-202612-884213', 5, 1, 'QB-1005-3947-12', 'QB-1001-4829-01', 320.00, 'TRANSFER', 'PENDING', 'Inter-Account Clearing Settlement', ''),
('TXN-202612-884215', 6, 5, 'QB-1006-8503-19', 'QB-1005-3947-12', 1140.00, 'TRANSFER', 'SUCCESS', 'Prototype Hardware Shipment', '');
