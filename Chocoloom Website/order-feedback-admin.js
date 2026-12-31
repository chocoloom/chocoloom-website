/**
 * Chocoloom Feedback Admin Viewer — Fetches & analyzes customer reviews from Supabase
 */

const SUPABASE_URL = 'https://ywyuqquzxydqmamgfkcn.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_NfgliNBcM0_4hrVLGd406A_jdhrTiS5';

let allReviews = [];
let filteredReviews = [];
let activeSourceChip = 'all';

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function normalizeRecord(row) {
    return {
        id: row.id || row.client_feedback_id || '',
        submittedAt: row.submitted_at || row.submittedAt || new Date().toISOString(),
        sources: Array.isArray(row.sources) ? row.sources : [],
        overallRating: Number(row.overall_rating ?? row.overallRating ?? 0),
        tasteRating: Number(row.taste_rating ?? row.tasteRating ?? 0),
        designRating: Number(row.design_rating ?? row.designRating ?? 0),
        deliveryRating: Number(row.delivery_rating ?? row.deliveryRating ?? 0),
        recommend: row.recommend || '—',
        orderedItems: Array.isArray(row.ordered_items) ? row.ordered_items : (Array.isArray(row.orderedItems) ? row.orderedItems : []),
        orderMode: row.order_mode || row.orderMode || '—',
        customerName: row.customer_name || row.customerName || '',
        customerPhone: row.customer_phone || row.customerPhone || '',
        orderId: row.order_id || row.orderId || '',
        visitFrequency: row.visit_frequency || row.visitFrequency || '',
        highlights: Array.isArray(row.highlights) ? row.highlights : [],
        notes: row.notes || '',
        photoDataUrl: row.photo_data_url || row.photoDataUrl || ''
    };
}

function setSyncStatus(isLive, label) {
    const badge = document.getElementById('syncStatusBadge');
    if (!badge) return;
    badge.className = isLive ? 'sync-badge' : 'sync-badge offline';
    badge.innerHTML = isLive
        ? `<i class="fa-solid fa-cloud-check"></i> ${escapeHtml(label)}`
        : `<i class="fa-solid fa-database"></i> ${escapeHtml(label)}`;
}

async function loadFeedbacks() {
    const badge = document.getElementById('syncStatusBadge');
    if (badge) {
        badge.className = 'sync-badge';
        badge.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Syncing...';
    }

    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/customer_feedback?select=*&order=submitted_at.desc`, {
            headers: {
                'apikey': SUPABASE_PUBLISHABLE_KEY,
                'Authorization': `Bearer ${SUPABASE_PUBLISHABLE_KEY}`
            }
        });
        if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
        }
        const rows = await res.json();
        allReviews = (Array.isArray(rows) ? rows : []).map(normalizeRecord);
        setSyncStatus(true, `Supabase Live (${allReviews.length})`);
    } catch (err) {
        console.warn('Falling back to localStorage cache:', err);
        try {
            const local = JSON.parse(localStorage.getItem('chocoloom_customer_feedbacks') || '[]');
            allReviews = local.map(normalizeRecord);
        } catch (e) {
            allReviews = [];
        }
        setSyncStatus(false, 'Local Cache');
    }

    populateSourceDropdown();
    renderBreakdown();
    applyFilters();
}

function populateSourceDropdown() {
    const select = document.getElementById('sourceFilter');
    if (!select) return;
    const current = select.value;
    const sources = new Set();
    allReviews.forEach(r => r.sources.forEach(s => sources.add(s)));
    const options = ['<option value="all">All Discovery Sources</option>'];
    Array.from(sources).sort().forEach(s => {
        options.push(`<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`);
    });
    select.innerHTML = options.join('');
    if (sources.has(current)) select.value = current;
}

function renderBreakdown() {
    const wrap = document.getElementById('sourceBreakdownChips');
    if (!wrap) return;

    const counts = {};
    allReviews.forEach(r => {
        r.sources.forEach(s => {
            counts[s] = (counts[s] || 0) + 1;
        });
    });

    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) {
        wrap.innerHTML = '<span style="font-size:12.5px; color:var(--taupe-light);">No discovery data yet.</span>';
        return;
    }

    const pills = [
        `<button type="button" class="source-stat-pill ${activeSourceChip === 'all' ? 'active' : ''}" onclick="selectSourceChip('all')">
            All <span class="count-badge">${allReviews.length}</span>
        </button>`
    ];

    entries.forEach(([src, count]) => {
        pills.push(
            `<button type="button" class="source-stat-pill ${activeSourceChip === src ? 'active' : ''}" onclick="selectSourceChip('${escapeHtml(src)}')">
                ${escapeHtml(src)} <span class="count-badge">${count}</span>
            </button>`
        );
    });

    wrap.innerHTML = pills.join('');
}

function selectSourceChip(src) {
    activeSourceChip = src;
    const select = document.getElementById('sourceFilter');
    if (select) select.value = src;
    renderBreakdown();
    applyFilters();
}

function applyFilters() {
    const q = (document.getElementById('searchInput')?.value || '').trim().toLowerCase();
    const ratingVal = document.getElementById('ratingFilter')?.value || 'all';
    const sourceVal = document.getElementById('sourceFilter')?.value || 'all';
    const modeVal = document.getElementById('modeFilter')?.value || 'all';

    if (sourceVal !== activeSourceChip) {
        activeSourceChip = sourceVal;
        renderBreakdown();
    }

    filteredReviews = allReviews.filter(r => {
        if (ratingVal === '5' && r.overallRating !== 5) return false;
        if (ratingVal === '4' && r.overallRating < 4) return false;
        if (ratingVal === '3' && r.overallRating > 3) return false;
        if (sourceVal !== 'all' && !r.sources.includes(sourceVal)) return false;
        if (modeVal !== 'all' && r.orderMode !== modeVal) return false;
        if (q) {
            const hay = [
                r.customerName,
                r.customerPhone,
                r.orderId,
                r.notes,
                r.sources.join(' '),
                r.orderedItems.join(' '),
                r.highlights.join(' ')
            ].join(' ').toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    updateKPIs();
    renderReviews();
}

function updateKPIs() {
    const list = filteredReviews;
    document.getElementById('kpiTotal').textContent = list.length;
    document.getElementById('kpiFilteredSub').textContent =
        list.length === allReviews.length ? 'All submissions' : `Filtered of ${allReviews.length}`;

    if (list.length === 0) {
        document.getElementById('kpiAvg').textContent = '0.0 ★';
        document.getElementById('kpiTopSource').textContent = '—';
        document.getElementById('kpiTopSourceSub').textContent = 'No matching reviews';
        document.getElementById('kpiRecommend').textContent = '0%';
        return;
    }

    const avg = list.reduce((sum, r) => sum + (r.overallRating || 0), 0) / list.length;
    document.getElementById('kpiAvg').textContent = `${avg.toFixed(1)} ★`;

    const srcCounts = {};
    list.forEach(r => r.sources.forEach(s => { srcCounts[s] = (srcCounts[s] || 0) + 1; }));
    const top = Object.entries(srcCounts).sort((a, b) => b[1] - a[1])[0];
    if (top) {
        document.getElementById('kpiTopSource').textContent = top[0];
        const pct = Math.round((top[1] / list.length) * 100);
        document.getElementById('kpiTopSourceSub').textContent = `${top[1]} reviews (${pct}%)`;
    } else {
        document.getElementById('kpiTopSource').textContent = '—';
    }

    const recCount = list.filter(r => r.recommend === 'Definitely Yes!' || r.recommend === 'Probably Yes').length;
    document.getElementById('kpiRecommend').textContent = `${Math.round((recCount / list.length) * 100)}%`;
}

function formatDateIST(iso) {
    try {
        return new Intl.DateTimeFormat('en-IN', {
            timeZone: 'Asia/Kolkata',
            dateStyle: 'medium',
            timeStyle: 'short'
        }).format(new Date(iso));
    } catch (e) {
        return iso;
    }
}

function getInitials(name) {
    const clean = (name || '').trim();
    if (!clean) return 'C';
    const parts = clean.split(/\s+/);
    return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

function openLightbox(src) {
    const box = document.getElementById('photoLightbox');
    const img = document.getElementById('lightboxImg');
    if (box && img) {
        img.src = src;
        box.classList.add('open');
    }
}

function renderReviews() {
    const container = document.getElementById('reviewsContainer');
    if (!container) return;

    if (filteredReviews.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <i class="fa-solid fa-mug-hot"></i>
                <h3 style="color:var(--espresso); margin-bottom:4px;">No reviews found</h3>
                <p style="font-size:13px;">Customer feedback submitted from the form will appear here automatically.</p>
            </div>`;
        return;
    }

    container.innerHTML = filteredReviews.map(r => {
        const displayName = r.customerName || 'Chocoloom Customer';
        const subRatings = [];
        if (r.tasteRating) subRatings.push(`<span><i class="fa-solid fa-star"></i>Taste: ${r.tasteRating}/5</span>`);
        if (r.designRating) subRatings.push(`<span><i class="fa-solid fa-star"></i>Design: ${r.designRating}/5</span>`);
        if (r.deliveryRating) subRatings.push(`<span><i class="fa-solid fa-star"></i>Delivery: ${r.deliveryRating}/5</span>`);

        return `
        <article class="review-card">
            <div class="review-top">
                <div class="reviewer-info">
                    <div class="reviewer-avatar">${escapeHtml(getInitials(r.customerName))}</div>
                    <div>
                        <div class="reviewer-name">${escapeHtml(displayName)}</div>
                        <div class="reviewer-meta">
                            <span>${escapeHtml(r.orderMode)}</span>
                            ${r.visitFrequency ? `<span>&bull; ${escapeHtml(r.visitFrequency)}</span>` : ''}
                            ${r.orderId ? `<span>&bull; ${escapeHtml(r.orderId)}</span>` : ''}
                        </div>
                    </div>
                </div>
                <div class="star-pill">
                    <i class="fa-solid fa-star"></i> ${r.overallRating}.0
                </div>
            </div>

            <div class="review-tags">
                ${r.sources.map(s => `<span class="tag-chip gold"><i class="fa-solid fa-compass"></i> ${escapeHtml(s)}</span>`).join('')}
                ${r.recommend && r.recommend !== '—' ? `<span class="tag-chip green"><i class="fa-solid fa-thumbs-up"></i> ${escapeHtml(r.recommend)}</span>` : ''}
                ${r.orderedItems.map(item => `<span class="tag-chip">${escapeHtml(item)}</span>`).join('')}
                ${r.highlights.map(hl => `<span class="tag-chip"><i class="fa-solid fa-sparkles"></i> ${escapeHtml(hl)}</span>`).join('')}
            </div>

            ${subRatings.length ? `<div class="sub-ratings-row">${subRatings.join('')}</div>` : ''}

            ${r.notes ? `<div class="review-notes">${escapeHtml(r.notes)}</div>` : ''}

            ${r.photoDataUrl ? `<img src="${escapeHtml(r.photoDataUrl)}" alt="Celebration photo" class="review-photo-thumb" onclick="openLightbox(this.src)">` : ''}

            <div class="review-footer">
                <span>${escapeHtml(formatDateIST(r.submittedAt))}</span>
                ${r.customerPhone
                    ? `<a href="https://wa.me/91${escapeHtml(r.customerPhone.replace(/\D/g, '').slice(-10))}" target="_blank" class="phone-link"><i class="fa-brands fa-whatsapp"></i> ${escapeHtml(r.customerPhone)}</a>`
                    : '<span>No phone shared</span>'}
            </div>
        </article>`;
    }).join('');
}

function exportCsv() {
    if (filteredReviews.length === 0) return;
    const headers = ['Date (IST)', 'Name', 'Phone', 'Order ID', 'Discovered Via', 'Overall Rating', 'Taste', 'Design', 'Delivery', 'Recommend', 'Order Mode', 'Ordered Items', 'Highlights', 'Notes'];
    const escapeCsv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filteredReviews.map(r => [
        formatDateIST(r.submittedAt),
        r.customerName,
        r.customerPhone,
        r.orderId,
        r.sources.join('; '),
        r.overallRating,
        r.tasteRating || '',
        r.designRating || '',
        r.deliveryRating || '',
        r.recommend,
        r.orderMode,
        r.orderedItems.join('; '),
        r.highlights.join('; '),
        r.notes
    ].map(escapeCsv).join(','));

    const csv = [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chocoloom-feedback-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}

document.addEventListener('DOMContentLoaded', loadFeedbacks);
