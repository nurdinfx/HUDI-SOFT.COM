const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
// Removed standard cors package for a more robust manual middleware implementation
const app = express();
const PORT = process.env.PORT || 4000;

// 1. CORS - Production Ready Manual Middleware
app.use((req, res, next) => {
    const origin = req.headers.origin;
    const allowedOrigins = [
        'https://hudi-soft-hms.vercel.app',
        'https://hms.hudisoft.online',
        'https://www.hms.hudisoft.online',
        'https://hudi-soft.com',
        'https://www.hudi-soft.com',
        'http://localhost:3000',
        'http://localhost:3001',
        'https://hudi-soft-hms.onrender.com',
        'https://hudi-soft-com-hms-rent-hu35.onrender.com'
    ];
    
    // Add FRONTEND_URL from env if available
    if (process.env.FRONTEND_URL) {
        allowedOrigins.push(process.env.FRONTEND_URL.replace(/\/$/, ''));
    }

    // Check if origin is allowed or is a Vercel/Hudisoft subdomain
    const isAllowed = origin && (
        allowedOrigins.includes(origin.replace(/\/$/, '')) || 
        origin.endsWith('.vercel.app') || 
        origin.endsWith('.hudisoft.online') ||
        origin.endsWith('.hudi-soft.com') ||
        origin.includes('localhost')
    );

    if (isAllowed) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else if (!origin) {
        // Allow server-to-server / non-browser requests
        res.setHeader('Access-Control-Allow-Origin', '*');
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin, X-License-Key');
    res.setHeader('Access-Control-Max-Age', '86400'); // Cache preflight for 24h

    // Handle Preflight
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }
    next();
});

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
    const origin = req.headers.origin || 'No Origin';
    console.log(`📡 [${new Date().toLocaleTimeString()}] ${req.method} ${req.originalUrl} | Origin: ${origin}`);
    next();
});

// Routes
app.use('/api/license', require('./routes/license'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/pos', require('./routes/pos'));
app.use('/api/push', require('./routes/push'));
app.use('/api/patients', require('./routes/patients'));
app.use('/api/doctors', require('./routes/doctors'));
app.use('/api/appointments', require('./routes/appointments'));
app.use('/api/pharmacy', require('./routes/pharmacy'));
app.use('/api/pharmacy/purchase', require('./routes/pharmacy_purchase'));
app.use('/api/laboratory', require('./routes/laboratory'));
app.use('/api/billing', require('./routes/billing'));
app.use('/api/opd', require('./routes/opd'));
app.use('/api/ipd', require('./routes/ipd'));
app.use('/api/insurance', require('./routes/insurance'));
app.use('/api/users', require('./routes/users'));
app.use('/api/inventory', require('./routes/inventory'));
app.use('/api/accounts', require('./routes/accounts'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/audit', require('./routes/audit'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/credit', require('./routes/credit'));
app.use('/api/hr', require('./routes/hr'));
app.use('/api/daily-operations', require('./routes/daily_operations'));
app.use('/api/revenue-analytics', require('./routes/revenue_analytics'));
app.use('/api/procedures', require('./routes/procedures'));
app.use('/api/vitals', require('./routes/vitals'));

// Root & Health check
app.get('/', (req, res) => {
    res.json({ status: 'ok', service: 'HUDI-SOFT HMS API', health: '/api/health' });
});

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString(), uptime: process.uptime(), version: '1.2.0', features: ['pharmacy-transfer', 'daily-sales-closure', 'end-of-day-ledger', 'multi-tenant-license'] });
});

// Start listening immediately so Render/cloud hosts detect the open port right away,
// then run database migrations in the background.
const dbModule = require('./database');
app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🏥 Hospital Management API ready at http://0.0.0.0:${PORT}`);
    console.log(`   Health: http://0.0.0.0:${PORT}/api/health`);

    dbModule.promise.then(async () => {
        console.log('📦 Running Database Migrations...');
        const migrations = [
            ['Core Schema', require('./init_schema')],
            ['Core Tables', require('./migrate_tables')],
            ['License', require('./migrate_license')],
            ['Revenue Analytics', require('./migrate_revenue_analytics')],
            ['Multi Test', require('./migrate_multi_test')],
            ['Purchase Hub', require('./migrate_purchase_hub')],
            ['Push Subscriptions', require('./migrate_push_subscriptions')],
            ['Procedures', require('./migrate_procedures')],
            ['Pharmacy Accounts', require('./migrate_pharmacy_accounts')],
            ['Vitals', require('./migrate_vitals')],
            ['Pharmacy Transfer', require('./migrate_pharmacy_transfer')],
            ['Multi-Tenant Isolation', require('./migrate_tenants')]
        ];
        for (const [name, fn] of migrations) {
            try {
                await fn();
            } catch (err) {
                console.warn(`⚠️ [Migration] ${name} warning:`, err.message);
            }
        }
    }).catch(err => {
        console.error('❌ Failed to connect to database:', err);
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
});

// Error handler
app.use((err, req, res, next) => {
    console.error('❌ Server Error:', err);
    
    // Ensure CORS headers are sent even on error
    const origin = req.headers.origin;
    if (origin && (origin.includes('vercel.app') || origin.includes('hudisoft.online') || origin.includes('hudi-soft.com') || origin.includes('localhost'))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
    }

    res.status(500).json({ 
        error: 'Internal server error', 
        message: err.message,
        path: req.originalUrl
    });
});

module.exports = app;
