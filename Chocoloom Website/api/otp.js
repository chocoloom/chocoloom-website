module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, message: 'Method not allowed' });
    }

    const baseUrl = (process.env.OPENWA_OTP_BASE_URL || '').replace(/\/+$/, '');
    const apiKey = process.env.OPENWA_OTP_API_KEY || 'ow_live_ff4716ec421f5633159ef3073ad537034c88e0315aa699d5';

    if (!baseUrl) {
        return res.status(503).json({
            success: false,
            error: 'OTP_GATEWAY_NOT_CONFIGURED',
            message: 'Set OPENWA_OTP_BASE_URL in Vercel Environment Variables to connect your live OpenWA-OTP server.'
        });
    }

    try {
        const { action, phone, otp } = req.body || {};
        if (action !== 'send' && action !== 'verify') {
            return res.status(400).json({ success: false, message: 'Invalid OTP action' });
        }

        const endpoint = `${baseUrl}/api/v1/apps/chocoloom/${action}`;
        const payload = action === 'verify' ? { phone, otp } : { phone };

        const upstream = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey
            },
            body: JSON.stringify(payload)
        });

        const data = await upstream.json().catch(() => ({}));
        return res.status(upstream.status).json(data);
    } catch (err) {
        return res.status(502).json({
            success: false,
            error: 'OTP_GATEWAY_UNREACHABLE',
            message: 'Unable to reach OpenWA-OTP server.'
        });
    }
}
