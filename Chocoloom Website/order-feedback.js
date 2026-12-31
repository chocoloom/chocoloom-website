/**
 * Chocoloom Customer Feedback — Interactive Form & Supabase Persistence
 */

const SUPABASE_URL = 'https://ywyuqquzxydqmamgfkcn.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_NfgliNBcM0_4hrVLGd406A_jdhrTiS5';

const RATING_CAPTIONS = {
    1: 'Needs Improvement — We’re sorry!',
    2: 'Fair — We can do better',
    3: 'Good — Thanks for sharing!',
    4: 'Great! — Glad you enjoyed it',
    5: 'Loved It! — Made our day ✨'
};

const state = {
    sources: [],
    otherSource: '',
    overallRating: 0,
    subRatings: {
        taste: 0,
        design: 0,
        delivery: 0
    },
    recommend: 'Definitely Yes!',
    orderedItems: [],
    orderMode: 'Home Delivery',
    highlights: [],
    photoDataUrl: ''
};

let lastSubmittedRecord = null;

function goBack() {
    if (window.history.length > 1 && document.referrer) {
        window.history.back();
    } else {
        window.location.href = 'https://chocoloom.com';
    }
}

function updateStoreStatusIST() {
    try {
        const now = new Date();
        const fmt = new Intl.DateTimeFormat('en-US', {
            timeZone: 'Asia/Kolkata',
            hour: 'numeric',
            minute: 'numeric',
            hour12: false
        });
        const parts = fmt.formatToParts(now);
        let h = parseInt(parts.find(p => p.type === 'hour').value, 10);
        if (h === 24) h = 0;
        const m = parseInt(parts.find(p => p.type === 'minute').value, 10);
        const cur = h * 60 + m;
        const isOpen = cur >= 540 && cur < 1230; // 9:00 AM - 8:30 PM IST

        const statusWrap = document.getElementById('headerStoreStatus');
        const statusText = document.getElementById('headerStatusText');
        if (statusWrap && statusText) {
            statusText.textContent = isOpen ? 'Open Now' : 'Store Closed';
            statusWrap.classList.toggle('store-closed', !isOpen);
        }
    } catch (e) {
        // Fallback silently
    }
}

function hideError() {
    const banner = document.getElementById('formErrorBanner');
    if (banner) banner.classList.remove('visible');
}

function showError(msg) {
    const banner = document.getElementById('formErrorBanner');
    const text = document.getElementById('formErrorText');
    if (banner && text) {
        text.textContent = msg;
        banner.classList.add('visible');
        banner.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

function toggleSource(btn) {
    hideError();
    const src = btn.getAttribute('data-source');
    btn.classList.toggle('active');
    if (btn.classList.contains('active')) {
        if (!state.sources.includes(src)) state.sources.push(src);
    } else {
        state.sources = state.sources.filter(item => item !== src);
    }

    const otherWrap = document.getElementById('otherSourceWrap');
    if (otherWrap) {
        const hasOther = state.sources.includes('Other');
        otherWrap.classList.toggle('visible', hasOther);
        if (hasOther) {
            document.getElementById('otherSourceInput').focus();
        }
    }
}

function renderOverallStars(activeVal, hoverVal) {
    const stars = document.querySelectorAll('#overallStarsRow .star-btn');
    const target = hoverVal || activeVal;
    stars.forEach(star => {
        const val = parseInt(star.getAttribute('data-value'), 10);
        star.classList.toggle('active', val <= activeVal);
        star.classList.toggle('hovered', hoverVal > 0 && val <= hoverVal);
    });
    const caption = document.getElementById('overallRatingCaption');
    if (caption) {
        caption.textContent = RATING_CAPTIONS[target] || 'Tap a star to rate';
    }
}

function initStarRatings() {
    const overallRow = document.getElementById('overallStarsRow');
    if (overallRow) {
        overallRow.querySelectorAll('.star-btn').forEach(btn => {
            const val = parseInt(btn.getAttribute('data-value'), 10);
            btn.addEventListener('click', () => {
                hideError();
                state.overallRating = val;
                renderOverallStars(state.overallRating, 0);
            });
            btn.addEventListener('mouseenter', () => {
                renderOverallStars(state.overallRating, val);
            });
        });
        overallRow.addEventListener('mouseleave', () => {
            renderOverallStars(state.overallRating, 0);
        });
    }

    document.querySelectorAll('.mini-stars').forEach(group => {
        const category = group.getAttribute('data-category');
        const buttons = group.querySelectorAll('.mini-star-btn');
        buttons.forEach(btn => {
            const val = parseInt(btn.getAttribute('data-value'), 10);
            btn.addEventListener('click', () => {
                state.subRatings[category] = val;
                buttons.forEach(b => {
                    const bVal = parseInt(b.getAttribute('data-value'), 10);
                    b.classList.toggle('active', bVal <= val);
                });
            });
        });
    });
}

function setRecommend(btn) {
    document.querySelectorAll('#recommendRow .segment-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.recommend = btn.getAttribute('data-val');
}

function toggleOrderItem(btn) {
    const item = btn.getAttribute('data-item');
    btn.classList.toggle('active');
    if (btn.classList.contains('active')) {
        if (!state.orderedItems.includes(item)) state.orderedItems.push(item);
    } else {
        state.orderedItems = state.orderedItems.filter(i => i !== item);
    }
}

function setOrderMode(btn) {
    document.querySelectorAll('#orderModeRow .segment-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.orderMode = btn.getAttribute('data-mode');
}

function toggleHighlight(btn) {
    const hl = btn.getAttribute('data-hl');
    btn.classList.toggle('active');
    if (btn.classList.contains('active')) {
        if (!state.highlights.includes(hl)) state.highlights.push(hl);
    } else {
        state.highlights = state.highlights.filter(i => i !== hl);
    }
}

function handlePhotoSelect(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
        state.photoDataUrl = e.target.result;
        document.getElementById('feedbackPhotoPreviewImg').src = state.photoDataUrl;
        document.getElementById('feedbackPhotoPreviewWrap').style.display = 'block';
        document.getElementById('feedbackUploadDropzone').style.display = 'none';
    };
    reader.readAsDataURL(file);
}

function removePhotoPreview() {
    state.photoDataUrl = '';
    document.getElementById('feedbackPhotoInput').value = '';
    document.getElementById('feedbackPhotoPreviewWrap').style.display = 'none';
    document.getElementById('feedbackUploadDropzone').style.display = 'block';
}

function collectPayload() {
    const otherVal = (document.getElementById('otherSourceInput').value || '').trim();
    const sourcesList = state.sources.map(s => (s === 'Other' && otherVal ? `Other (${otherVal})` : s));

    return {
        id: 'FB-' + Date.now(),
        submittedAt: new Date().toISOString(),
        sources: sourcesList,
        overallRating: state.overallRating,
        tasteRating: state.subRatings.taste,
        designRating: state.subRatings.design,
        deliveryRating: state.subRatings.delivery,
        recommend: state.recommend,
        orderedItems: [...state.orderedItems],
        orderMode: state.orderMode,
        customerName: (document.getElementById('customerNameInput').value || '').trim(),
        customerPhone: (document.getElementById('customerPhoneInput').value || '').trim(),
        orderId: (document.getElementById('orderIdInput').value || '').trim(),
        visitFrequency: document.getElementById('visitFrequencySelect').value,
        highlights: [...state.highlights],
        notes: (document.getElementById('feedbackNotesInput').value || '').trim(),
        hasPhoto: Boolean(state.photoDataUrl)
    };
}

function validateForm() {
    if (state.sources.length === 0) {
        showError('Please select at least one option for how you came to know about Chocoloom.');
        return false;
    }
    if (state.overallRating === 0) {
        showError('Please tap a star to rate your overall experience.');
        return false;
    }
    return true;
}

function saveToLocalStorage(record) {
    try {
        const key = 'chocoloom_customer_feedbacks';
        const existing = JSON.parse(localStorage.getItem(key) || '[]');
        existing.unshift(record);
        localStorage.setItem(key, JSON.stringify(existing.slice(0, 100)));
    } catch (e) {
        // Ignore storage quota errors
    }
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function renderSummary(record) {
    const box = document.getElementById('feedbackSummaryBox');
    if (!box) return;
    const rows = [
        ['Discovered Via', record.sources.join(', ')],
        ['Overall Rating', `${record.overallRating} / 5 ★`],
        ['Recommend', record.recommend],
        ['Order Mode', record.orderMode]
    ];
    if (record.orderedItems.length > 0) {
        rows.push(['Items Ordered', record.orderedItems.join(', ')]);
    }
    if (record.customerName) {
        rows.push(['Customer', record.customerName]);
    }
    if (record.notes) {
        rows.push(['Review', record.notes]);
    }

    box.innerHTML = rows
        .map(([k, v]) => `<div class="summary-row"><span class="summary-key">${escapeHtml(k)}</span><span class="summary-val">${escapeHtml(v)}</span></div>`)
        .join('');
}

async function saveToSupabase(record) {
    const payload = {
        client_feedback_id: record.id,
        submitted_at: record.submittedAt,
        sources: record.sources,
        overall_rating: record.overallRating,
        taste_rating: record.tasteRating || null,
        design_rating: record.designRating || null,
        delivery_rating: record.deliveryRating || null,
        recommend: record.recommend,
        ordered_items: record.orderedItems,
        order_mode: record.orderMode,
        customer_name: record.customerName || null,
        customer_phone: record.customerPhone || null,
        order_id: record.orderId || null,
        visit_frequency: record.visitFrequency || null,
        highlights: record.highlights,
        notes: record.notes || null,
        photo_data_url: state.photoDataUrl || null
    };

    const res = await fetch(`${SUPABASE_URL}/rest/v1/customer_feedback`, {
        method: 'POST',
        headers: {
            'apikey': SUPABASE_PUBLISHABLE_KEY,
            'Authorization': `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
            'Content-Type': 'application/json',
            'Prefer': 'return=minimal'
        },
        body: JSON.stringify(payload)
    });

    if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Supabase error (${res.status}): ${errText}`);
    }
}

async function submitFeedback() {
    hideError();
    if (!validateForm()) return;

    const submitBtn = document.querySelector('.submit-btn');
    const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Submitting...';
    }

    const record = collectPayload();
    lastSubmittedRecord = record;
    saveToLocalStorage(record);

    try {
        await saveToSupabase(record);
    } catch (err) {
        console.error('Failed to sync feedback to Supabase:', err);
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalBtnHtml;
        }
    }

    document.getElementById('feedbackForm').style.display = 'none';
    document.getElementById('feedbackBottomBar').style.display = 'none';
    renderSummary(record);

    const successCard = document.getElementById('feedbackSuccessCard');
    successCard.classList.add('visible');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function sendFeedbackToWhatsApp(validateFirst) {
    if (validateFirst) {
        hideError();
        if (!validateForm()) return;
    }

    const record = lastSubmittedRecord || collectPayload();
    const stars = '⭐'.repeat(record.overallRating || 5);
    const subLines = [];
    if (record.tasteRating) subLines.push(`Taste: ${record.tasteRating}/5`);
    if (record.designRating) subLines.push(`Design: ${record.designRating}/5`);
    if (record.deliveryRating) subLines.push(`Packaging & Delivery: ${record.deliveryRating}/5`);

    const text =
        `*🍫 CHOCOLOOM – CUSTOMER FEEDBACK*\n\n` +
        `• *How I Found Chocoloom:* ${record.sources.join(', ') || 'Not specified'}\n` +
        `• *Overall Rating:* ${record.overallRating}/5 ${stars}\n` +
        (subLines.length ? `• *Ratings:* ${subLines.join(' | ')}\n` : '') +
        `• *Would Recommend:* ${record.recommend}\n` +
        `• *Order Mode:* ${record.orderMode} (${record.visitFrequency})\n` +
        (record.orderedItems.length ? `• *Ordered:* ${record.orderedItems.join(', ')}\n` : '') +
        (record.highlights.length ? `• *Loved Most:* ${record.highlights.join(', ')}\n` : '') +
        (record.customerName ? `• *Name:* ${record.customerName}\n` : '') +
        (record.customerPhone ? `• *Phone:* ${record.customerPhone}\n` : '') +
        (record.orderId ? `• *Order ID:* ${record.orderId}\n` : '') +
        (record.notes ? `• *Review:* ${record.notes}\n` : '') +
        (record.hasPhoto ? `• *Photo:* [Celebration photo ready to share in chat]\n` : '') +
        `\n_Thank you for crafting sweet moments in Bhimavaram!_ ✨`;

    const targetUrl = `https://wa.me/919849783788?text=${encodeURIComponent(text)}`;
    const win = window.open(targetUrl, '_blank');
    if (!win || win.closed || typeof win.closed === 'undefined') {
        window.location.href = targetUrl;
    }
}

function resetFeedbackForm() {
    lastSubmittedRecord = null;
    state.sources = [];
    state.overallRating = 0;
    state.subRatings = { taste: 0, design: 0, delivery: 0 };
    state.recommend = 'Definitely Yes!';
    state.orderedItems = [];
    state.orderMode = 'Home Delivery';
    state.highlights = [];

    document.getElementById('feedbackForm').reset();
    document.querySelectorAll('.source-card.active').forEach(el => el.classList.remove('active'));
    document.getElementById('otherSourceWrap').classList.remove('visible');
    renderOverallStars(0, 0);
    document.querySelectorAll('.mini-star-btn.active').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('#orderedItemsRow .segment-btn.active, #highlightsRow .segment-btn.active')
        .forEach(el => el.classList.remove('active'));

    document.querySelectorAll('#recommendRow .segment-btn').forEach((el, idx) => el.classList.toggle('active', idx === 0));
    document.querySelectorAll('#orderModeRow .segment-btn').forEach((el, idx) => el.classList.toggle('active', idx === 0));
    removePhotoPreview();

    document.getElementById('feedbackSuccessCard').classList.remove('visible');
    document.getElementById('feedbackForm').style.display = 'flex';
    document.getElementById('feedbackBottomBar').style.display = 'block';
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.addEventListener('DOMContentLoaded', () => {
    initStarRatings();
});
