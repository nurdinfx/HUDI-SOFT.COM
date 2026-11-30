const express = require('express');
const db = require('../database');
const { authenticate, logAction, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

const fmt = (s = {}) => ({
    name: s?.name || 'Hospital', 
    tagline: s?.tagline || '', 
    address: s?.address || '', 
    phone: s?.phone || '', 
    email: s?.email || '', 
    website: s?.website || '', 
    currency: s?.currency || 'USD', 
    taxRate: s?.tax_rate ?? 10, 
    logo: s?.logo || null,
    zaad: s?.zaad || '',
    sahal: s?.sahal || '',
    edahab: s?.edahab || '',
    mycash: s?.mycash || '',
    pharmacy_zaad: s?.pharmacy_zaad || '',
    pharmacy_sahal: s?.pharmacy_sahal || '',
    pharmacy_edahab: s?.pharmacy_edahab || '',
    pharmacy_mycash: s?.pharmacy_mycash || ''
});

router.get('/', async (req, res) => {
    try {
        const tenantId = req.tenantId;

        // Try to get settings for this tenant
        let result = await db.query('SELECT * FROM hospital_settings WHERE tenant_id = $1 LIMIT 1', [tenantId]);
        let row = result.rows[0];

        if (!row) {
            // Fallback: check if id=1 exists (legacy row without tenant)
            const baseResult = await db.query('SELECT * FROM hospital_settings WHERE id = 1 LIMIT 1');
            const baseRow = baseResult.rows[0];

            let hospitalName = 'Hospital';
            try {
                const licRow = await db.query('SELECT hospital_name FROM license_info WHERE tenant_id = $1 LIMIT 1', [tenantId]);
                hospitalName = licRow.rows[0]?.hospital_name || baseRow?.name || 'Hospital';
            } catch(e) {
                hospitalName = baseRow?.name || 'Hospital';
            }

            try {
                const maxIdRes = await db.query('SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM hospital_settings');
                const nextId = parseInt(maxIdRes.rows[0]?.next_id || 1);

                await db.query(`
                    INSERT INTO hospital_settings 
                        (id, name, tagline, address, phone, email, website, currency, tax_rate, logo,
                         zaad, sahal, edahab, mycash, pharmacy_zaad, pharmacy_sahal, pharmacy_edahab, pharmacy_mycash, tenant_id)
                    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
                    ON CONFLICT (id) DO NOTHING
                `, [
                    nextId,
                    hospitalName,
                    baseRow?.tagline || '',
                    baseRow?.address || '',
                    baseRow?.phone || '',
                    baseRow?.email || '',
                    baseRow?.website || '',
                    baseRow?.currency || 'USD',
                    baseRow?.tax_rate || 10,
                    baseRow?.logo || null,
                    baseRow?.zaad || '',
                    baseRow?.sahal || '',
                    baseRow?.edahab || '',
                    baseRow?.mycash || '',
                    baseRow?.pharmacy_zaad || '',
                    baseRow?.pharmacy_sahal || '',
                    baseRow?.pharmacy_edahab || '',
                    baseRow?.pharmacy_mycash || '',
                    tenantId
                ]);
            } catch(insErr) {
                console.warn('⚠️ hospital_settings insert warning:', insErr.message);
            }

            const refreshed = await db.query('SELECT * FROM hospital_settings WHERE tenant_id = $1 LIMIT 1', [tenantId]);
            row = refreshed.rows[0];
        }

        res.json(fmt(row || { name: 'Hospital', currency: 'USD', tax_rate: 10 }));
    } catch (err) {
        console.error('Settings GET error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

router.put('/', async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
    const tenantId = req.tenantId;
    try {
        const existingRes = await db.query('SELECT * FROM hospital_settings WHERE tenant_id = $1 LIMIT 1', [tenantId]);
        const existing = existingRes.rows[0];

        const { name, tagline, address, phone, email, website, currency, taxRate, logo,
                zaad, sahal, edahab, mycash, pharmacy_zaad, pharmacy_sahal, pharmacy_edahab, pharmacy_mycash } = req.body;

        if (!existing) {
            const maxIdRes = await db.query('SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM hospital_settings');
            const nextId = parseInt(maxIdRes.rows[0]?.next_id || 1);
            await db.query(`
                INSERT INTO hospital_settings 
                    (id, name, tagline, address, phone, email, website, currency, tax_rate, logo,
                     zaad, sahal, edahab, mycash, pharmacy_zaad, pharmacy_sahal, pharmacy_edahab, pharmacy_mycash, tenant_id)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
            `, [nextId, name || 'Hospital', tagline || '', address || '', phone || '', email || '',
                website || '', currency || 'USD', taxRate || 10, logo || null,
                zaad || '', sahal || '', edahab || '', mycash || '',
                pharmacy_zaad || '', pharmacy_sahal || '', pharmacy_edahab || '', pharmacy_mycash || '',
                tenantId]);
        } else {
            await db.query(`
                UPDATE hospital_settings SET
                    name=$1, tagline=$2, address=$3, phone=$4, email=$5, website=$6,
                    currency=$7, tax_rate=$8, logo=$9,
                    zaad=$10, sahal=$11, edahab=$12, mycash=$13,
                    pharmacy_zaad=$14, pharmacy_sahal=$15, pharmacy_edahab=$16, pharmacy_mycash=$17
                WHERE tenant_id=$18
            `, [
                name || existing.name,
                tagline ?? existing.tagline,
                address || existing.address,
                phone || existing.phone,
                email || existing.email,
                website ?? existing.website,
                currency || existing.currency,
                taxRate ?? existing.tax_rate,
                logo ?? existing.logo,
                zaad ?? existing.zaad,
                sahal ?? existing.sahal,
                edahab ?? existing.edahab,
                mycash ?? existing.mycash,
                pharmacy_zaad ?? existing.pharmacy_zaad,
                pharmacy_sahal ?? existing.pharmacy_sahal,
                pharmacy_edahab ?? existing.pharmacy_edahab,
                pharmacy_mycash ?? existing.pharmacy_mycash,
                tenantId
            ]);
        }

        logAction(req.user.id, req.user.name, req.user.role, 'UPDATE', 'Settings', 'Hospital settings updated', req.ip);
        const updatedRes = await db.query('SELECT * FROM hospital_settings WHERE tenant_id = $1 LIMIT 1', [tenantId]);
        res.json(fmt(updatedRes.rows[0]));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ── ADMIN: Reset all financial/transactional data ──────────────
// Clears: invoices, account_entries, pharmacy transactions, purchase orders,
//         batches, daily_operations, manual_daily_revenue, insurance_claims
// Preserves: patients, doctors, medicines, lab catalog, inventory, users, settings
router.delete('/admin/reset-financial', async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
    const tenantId = req.tenantId;

    const tables = [
        'insurance_claims',
        'daily_operations',
        'account_entries',
        'manual_daily_revenue',
        'pharmacy_returns',
        'pharmacy_transaction_items',
        'pharmacy_transactions',
        'pharmacy_purchase_items',
        'pharmacy_supplier_returns',
        'pharmacy_batches',
        'pharmacy_purchase_orders',
        'credit_transactions',
        'credit_ledger',
        'employee_ledger',
        'employee_expenses',
        'employee_payroll',
        'procedures',
        'invoices',
    ];

    try {
        await db.exec('BEGIN');

        for (const table of tables) {
            try {
                await db.query(`DELETE FROM ${table} WHERE tenant_id = $1`, [tenantId]);
            } catch (e) {
                console.warn(`⚠️  Could not clear ${table}: ${e.message}`);
            }
        }

        // Reset balances on master tables for this tenant only
        try { await db.query("UPDATE credit_customers SET outstanding_balance = 0, total_credit_taken = 0, total_payments_made = 0 WHERE tenant_id = $1", [tenantId]); } catch(e){}
        try { await db.query("UPDATE employees SET outstanding_balance = 0 WHERE tenant_id = $1", [tenantId]); } catch(e){}
        try { await db.query("UPDATE department_budgets SET budget_amount = 0 WHERE tenant_id = $1", [tenantId]); } catch(e){}
        try { await db.query("UPDATE patient_credits SET balance = 0 WHERE tenant_id = $1", [tenantId]); } catch(e){}
        try { await db.query("UPDATE medicines SET status = CASE WHEN quantity = 0 THEN 'out-of-stock' WHEN quantity <= reorder_level THEN 'low-stock' ELSE 'in-stock' END WHERE tenant_id = $1", [tenantId]); } catch(e){}

        await db.exec('COMMIT');

        logAction(req.user.id, req.user.name, req.user.role, 'DELETE', 'Settings', 'ADMIN: Full financial data reset performed', req.ip);

        res.json({
            success: true,
            message: 'All financial and transactional data cleared for your hospital. Patients, medicines, inventory, and users are preserved.'
        });
    } catch (err) {
        try { await db.exec('ROLLBACK'); } catch(e) {}
        console.error('❌ Financial reset error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
