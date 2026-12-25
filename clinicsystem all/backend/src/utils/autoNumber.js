const { query } = require('../db/pool');

const pad = (n) => String(n).padStart(4, '0');

const nextNumber = async (table, column, clinicId, prefix, dbClient) => {
  const exec = dbClient ? (text, params) => dbClient.query(text, params) : query;
  if (dbClient) {
    await exec(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`${table}:${clinicId}`]);
  }
  const { rows } = await exec(
    `SELECT COALESCE(MAX(CAST(SUBSTRING(${column} FROM '([0-9]+)$') AS BIGINT)), 0) AS max_num
     FROM ${table}
     WHERE clinic_id = $1`,
    [clinicId]
  );
  return `${prefix}-${pad(Number(rows[0].max_num) + 1)}`;
};

const nextPatientNumber     = (cid, client) => nextNumber('patients', 'patient_number', cid, 'P', client);
const nextAppointmentNumber = (cid, client) => nextNumber('appointments', 'appointment_number', cid, 'APT', client);
const nextRecordNumber      = (cid, client) => nextNumber('consultation_notes', 'record_number', cid, 'MR', client);
const nextInvoiceNumber     = (cid, client) => nextNumber('invoices', 'invoice_number', cid, 'INV', client);
const nextLabNumber         = (cid, client) => nextNumber('lab_requests', 'request_number', cid, 'LAB', client);
const nextSaleNumber        = (cid, client) => nextNumber('pharmacy_sales', 'sale_number', cid, 'SAL', client);

module.exports = {
  nextPatientNumber,
  nextAppointmentNumber,
  nextRecordNumber,
  nextInvoiceNumber,
  nextLabNumber,
  nextSaleNumber,
};
