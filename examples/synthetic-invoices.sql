-- Optional: run once in a new, empty Fabric Warehouse.
CREATE TABLE dbo.DemoInvoices (
    InvoiceNumber varchar(20) NOT NULL,
    SupplierName varchar(80) NOT NULL,
    AmountUsd decimal(12, 2) NOT NULL,
    DueDate date NOT NULL,
    PaymentStatus varchar(20) NOT NULL,
    HoldReason varchar(30) NULL
);

CREATE TABLE dbo.DemoInvoiceLines (
    InvoiceNumber varchar(20) NOT NULL,
    LineNumber int NOT NULL,
    Description varchar(100) NOT NULL,
    PurchaseOrderNumber varchar(20) NOT NULL,
    MatchStatus varchar(20) NOT NULL
);

INSERT INTO dbo.DemoInvoices
    (InvoiceNumber, SupplierName, AmountUsd, DueDate, PaymentStatus, HoldReason)
VALUES
    ('DEMO-1001', 'Example Office Supply', 820.25, CAST(DATEADD(day, 5, GETUTCDATE()) AS date), 'ON_HOLD', 'OFF_PO_ITEM'),
    ('DEMO-1002', 'Sample Parts Company', 125.00, CAST(DATEADD(day, -2, GETUTCDATE()) AS date), 'OPEN', NULL);

INSERT INTO dbo.DemoInvoiceLines
    (InvoiceNumber, LineNumber, Description, PurchaseOrderNumber, MatchStatus)
VALUES
    ('DEMO-1001', 1, 'Desk accessories', 'DEMO-PO-001', 'MATCHED'),
    ('DEMO-1001', 2, 'Standing desk', 'DEMO-PO-001', 'OFF_PO'),
    ('DEMO-1002', 1, 'Replacement parts', 'DEMO-PO-002', 'MATCHED');
