/**
 * Chocoloom Official React 18 Interactive Component Suite
 * Progressive React islands for Custom Cake Studio, Dynamic Pricing, and Realtime Cart
 */
(function(window) {
    'use strict';

    // Verify React runtime availability
    if (typeof window.React === 'undefined' || typeof window.ReactDOM === 'undefined') {
        console.warn('Chocoloom React: React or ReactDOM is not loaded yet.');
        return;
    }

    const { createElement: e, useState, useEffect, useMemo } = window.React;
    const { createRoot } = window.ReactDOM;

    // Helper for asset URLs
    const getAsset = function(path) {
        return (typeof window.getThemeAssetUrl === 'function') ? window.getThemeAssetUrl(path) : path;
    };

    // ==========================================
    // 1. REACT INTERACTIVE CAKE CUSTOMIZER STUDIO
    // ==========================================
    function ReactCakeCustomizer(props) {
        const dish = props.dish || {};
        const onAdd = props.onAdd || window.confirmAddCustomizedItem;
        const onClose = props.onClose || window.closeCustomizationModal;

        const isBento = Boolean(
            (dish.category && dish.category.toLowerCase().includes('bento')) ||
            (dish.name && dish.name.toLowerCase().includes('bento'))
        );
        const allWeights = [
            { key: 'half_kg', label: '0.5 kg', serves: '2-4 Guests', icon: '🎂' },
            { key: '1kg', label: '1.0 kg', serves: '6-8 Guests', icon: '🎉' },
            { key: '1_5kg', label: '1.5 kg', serves: '10-12 Guests', icon: '✨' },
            { key: '2kg', label: '2.0 kg', serves: '16-18 Guests', icon: '👑' },
            { key: '3kg', label: '3.0 kg', serves: '20+ Grand Celebration', icon: '🏆' }
        ];
        const enabledWeightKeys = Array.isArray(dish.enabled_weights) ? dish.enabled_weights : null;
        const weights = enabledWeightKeys
            ? allWeights.filter(w => enabledWeightKeys.includes(w.key))
            : allWeights;

        const hasWeight = (dish.has_weight !== false) && !isBento && weights.length > 0;
        const hasCooling = (dish.has_cooling !== false) && !isBento;
        const isCoolingCategory = Boolean(
            (dish.category && dish.category.toLowerCase().includes('cooling')) ||
            (dish.name && dish.name.toLowerCase().includes('cooling'))
        );
        const defaultInitialCooling = hasCooling
            ? (props.initialCooling !== undefined ? Boolean(props.initialCooling) : (isCoolingCategory || (dish.has_cooling === true && !hasWeight)))
            : false;

        const defaultWeightKey = hasWeight
            ? (props.initialWeightKey && weights.some(w => w.key === props.initialWeightKey) ? props.initialWeightKey : weights[0].key)
            : 'standard';

        const [weightKey, setWeightKey] = useState(defaultWeightKey);
        const [isCooling, setIsCooling] = useState(defaultInitialCooling);
        const [isEggless, setIsEggless] = useState(Boolean(props.initialEggless));
        const autoInitialFlavour = props.initialFlavour || ((typeof window.detectDefaultFlavour === 'function') ? window.detectDefaultFlavour(dish, !defaultInitialCooling) : 'Chocolate');
        const [flavour, setFlavour] = useState(autoInitialFlavour);
        const [message, setMessage] = useState('');
        const [addedAnim, setAddedAnim] = useState(false);

        const normalFlavoursList = [
            { id: 'vanilla', name: 'Vanilla', icon: '🍦', tag: 'Classic', extraPrice: 0, tier: 'Classic' },
            { id: 'butterscotch', name: 'Butterscotch', icon: '🧈', tag: 'Crunch', extraPrice: 0, tier: 'Classic' },
            { id: 'strawberry', name: 'Strawberry', icon: '🍓', tag: 'Fresh', extraPrice: 50, tier: 'Deluxe' },
            { id: 'pineapple', name: 'Pineapple', icon: '🍍', tag: 'Tropical', extraPrice: 0, tier: 'Classic' },
            { id: 'chocolate', name: 'Chocolate', icon: '🍫', tag: 'Signature', extraPrice: 0, tier: 'Classic' }
        ];

        const coolingFlavoursList = [
            { id: 'vanilla', name: 'Vanilla', icon: '🍦', tag: 'Classic', extraPrice: 0, tier: 'Classic' },
            { id: 'butterscotch', name: 'Butterscotch', icon: '🧈', tag: 'Crunch', extraPrice: 0, tier: 'Classic' },
            { id: 'strawberry', name: 'Strawberry', icon: '🍓', tag: 'Fresh', extraPrice: 50, tier: 'Deluxe' },
            { id: 'pineapple', name: 'Pineapple', icon: '🍍', tag: 'Tropical', extraPrice: 0, tier: 'Classic' },
            { id: 'blueberry', name: 'Blueberry', icon: '🫐', tag: 'Berry', extraPrice: 50, tier: 'Deluxe' },
            { id: 'black_currant', name: 'Black Currant', icon: '🍇', tag: 'Berry', extraPrice: 50, tier: 'Deluxe' },
            { id: 'chocolate', name: 'Chocolate', icon: '🍫', tag: 'Signature', extraPrice: 0, tier: 'Classic' },
            { id: 'black_forest', name: 'Black Forest', icon: '🍒', tag: 'Classic', extraPrice: 0, tier: 'Classic' },
            { id: 'milk_badam', name: 'Milk Badam', icon: '🥛', tag: 'Royal', extraPrice: 100, tier: 'Royal' },
            { id: 'honey_almond', name: 'Honey Almond', icon: '🍯', tag: 'Gourmet', extraPrice: 100, tier: 'Royal' },
            { id: 'red_velvet', name: 'Red Velvet', icon: '❤️', tag: 'Luxe', extraPrice: 50, tier: 'Deluxe' },
            { id: 'white_forest', name: 'White Forest', icon: '🍰', tag: 'Delight', extraPrice: 0, tier: 'Classic' },
            { id: 'caramel', name: 'Caramel', icon: '🍮', tag: 'Sweet', extraPrice: 50, tier: 'Deluxe' },
            { id: 'milky_butterscotch', name: 'Milky Butterscotch', icon: '🍨', tag: 'Creamy', extraPrice: 50, tier: 'Deluxe' },
            { id: 'nutty_bubble', name: 'Nutty Bubble', icon: '🫧', tag: 'Special', extraPrice: 100, tier: 'Royal' }
        ];

        const activeFlavoursList = (isBento || isCooling) ? coolingFlavoursList : normalFlavoursList;

        const handleToggleCooling = (newCooling) => {
            setIsCooling(newCooling);
            const targetList = (isBento || newCooling) ? coolingFlavoursList : normalFlavoursList;
            if (flavour && !targetList.some(f => f.name.toLowerCase() === flavour.toLowerCase())) {
                const newDefault = (typeof window.detectDefaultFlavour === 'function') ? window.detectDefaultFlavour(dish, !newCooling) : 'Chocolate';
                setFlavour(newDefault);
            }
        };

        // Dynamic price calculation (No kg weight multipliers for Bento cakes!)
        const basePrice = useMemo(() => {
            if (!hasWeight) return Number(dish.price || dish.price_half_kg || 349);
            const priceMap = {
                'half_kg': Number(dish.price_half_kg || dish.price || 499),
                '1kg': Number(dish.price_1kg || (dish.price ? dish.price * 1.85 : 899)),
                '1_5kg': Number(dish.price_1_5kg || (dish.price ? dish.price * 2.7 : 1299)),
                '2kg': Number(dish.price_2kg || (dish.price ? dish.price * 3.5 : 1699)),
                '3kg': Number(dish.price_3kg || (dish.price ? dish.price * 5.0 : 2399))
            };
            return priceMap[weightKey] || 499;
        }, [dish, weightKey, hasWeight]);

        const coolingPrice = useMemo(() => {
            if (!isCooling || !hasCooling) return 0;
            const baseCool = Number(dish.cooling_price_half_kg || 50);
            if (!hasWeight) return baseCool;
            const coolingMap = {
                'half_kg': baseCool,
                '1kg': Number(dish.cooling_price_1kg || Math.round(baseCool * 1.8)),
                '1_5kg': Number(dish.cooling_price_1_5kg || Math.round(baseCool * 2.5)),
                '2kg': Number(dish.cooling_price_2kg || Math.round(baseCool * 3.2)),
                '3kg': Number(dish.cooling_price_3kg || Math.round(baseCool * 4.5))
            };
            return coolingMap[weightKey] || baseCool;
        }, [isCooling, hasCooling, dish, weightKey, hasWeight]);

        const flavourPrice = useMemo(() => {
            if (!flavour) return 0;
            if (typeof window.getFlavourExtraPrice === 'function') {
                return window.getFlavourExtraPrice(dish, flavour, hasWeight ? weightKey : 'half_kg');
            }
            if (dish && dish.flavour_prices && typeof dish.flavour_prices === 'object') {
                if (dish.flavour_prices[flavour] !== undefined) return Number(dish.flavour_prices[flavour]) || 0;
                const fKey = flavour.toLowerCase().replace(/\s+/g, '_');
                if (dish.flavour_prices[fKey] !== undefined) return Number(dish.flavour_prices[fKey]) || 0;
            }
            const activeItem = activeFlavoursList.find(f => f.name.toLowerCase() === flavour.toLowerCase());
            return (activeItem && activeItem.extraPrice) ? Number(activeItem.extraPrice) : 0;
        }, [flavour, dish, activeFlavoursList, weightKey, hasWeight]);

        const egglessPrice = isEggless ? (hasWeight ? (weightKey === 'half_kg' ? 30 : 50) : 30) : 0;

        const totalPrice = Math.round(basePrice + coolingPrice + flavourPrice + egglessPrice);

        const hasFlavours = isBento || (dish.has_flavours !== false);
        const isFlavourChosen = !hasFlavours || Boolean(flavour);

        const handleAddToCart = () => {
            if (!isFlavourChosen) {
                if (typeof window.showToast === 'function') {
                    window.showToast('Please select a cake flavour before adding to cart!', 'fa-solid fa-wand-magic-sparkles', '#ef4444');
                }
                const sec = document.getElementById('reactFlavoursSection');
                if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }

            setAddedAnim(true);
            setTimeout(() => setAddedAnim(false), 1000);

            // Update global AppState / Customization
            const payload = {
                dish: dish,
                selectedWeightKey: hasWeight ? weightKey : 'standard',
                selectedWeight: isBento ? 'Bento Box' : 'Standard',
                selectedFlavour: flavour,
                isCooling: isCooling,
                isEggless: isEggless,
                customMessage: message,
                unitPrice: totalPrice
            };

            if (typeof window.confirmAddCustomizedItemWithDetails === 'function') {
                window.confirmAddCustomizedItemWithDetails(payload);
            } else if (typeof onAdd === 'function') {
                onAdd(payload);
            }
        };

        const dishImg = getAsset(dish.image || 'assets/logo.png');

        return e('div', { className: 'react-cake-studio-card', style: { padding: '14px', background: '#f4f5f7', borderRadius: '20px' } },
            // Header summary card
            e('div', { style: { display: 'flex', gap: '14px', alignItems: 'center', marginBottom: '12px', padding: '14px', background: '#ffffff', borderRadius: '18px', border: '1px solid rgba(15, 23, 42, 0.05)', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)' } },
                e('img', {
                    src: dishImg,
                    alt: dish.name || 'Cake',
                    style: { width: '68px', height: '68px', borderRadius: '14px', objectFit: 'cover', border: '1px solid #f1f5f9', flexShrink: 0 },
                    onError: (ev) => { ev.target.src = getAsset('assets/logo.png'); }
                }),
                e('div', { style: { flex: 1, minWidth: 0 } },
                    e('div', { style: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '5px' } },
                        e('span', { style: { fontSize: '10px', fontWeight: '700', background: '#f1f5f9', color: '#475569', padding: '3px 8px', borderRadius: '999px', textTransform: 'uppercase', letterSpacing: '0.4px' } },
                            dish.category || 'Artisan Cake'
                        ),
                        e('span', { style: { fontSize: '10px', fontWeight: '700', background: isEggless ? '#dcfce7' : '#fef3c7', color: isEggless ? '#15803d' : '#b45309', padding: '3px 8px', borderRadius: '999px' } },
                            isEggless ? '🌱 100% Eggless' : '🥚 With Egg'
                        )
                    ),
                    e('h3', { style: { margin: '0 0 3px', fontSize: '16.5px', fontWeight: '800', color: '#0f172a', lineHeight: '1.25' } }, dish.name || 'Artisan Celebration Cake'),
                    e('div', { style: { fontSize: '12px', color: '#64748b', fontWeight: '500' } }, 'Handcrafted fresh per order in Bhimavaram')
                )
            ),

            // Section 1: Weight Selector
            hasWeight ? e('div', { style: { marginBottom: '12px', background: '#ffffff', borderRadius: '18px', padding: '14px', border: '1px solid rgba(15, 23, 42, 0.05)', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)' } },
                e('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' } },
                    e('span', { style: { fontSize: '13px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' } },
                        'Choose Cake Weight'
                    ),
                    e('span', { style: { fontSize: '11px', color: '#64748b', fontWeight: '600' } }, 'Select size')
                ),
                e('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))', gap: '8px' } },
                    weights.map(w => {
                        const isSelected = weightKey === w.key;
                        return e('button', {
                            key: w.key,
                            type: 'button',
                            onClick: () => setWeightKey(w.key),
                            style: {
                                padding: '10px 8px',
                                borderRadius: '14px',
                                border: isSelected ? '2px solid #0f172a' : '1px solid #e2e8f0',
                                background: isSelected ? '#f8fafc' : '#ffffff',
                                color: '#0f172a',
                                cursor: 'pointer',
                                textAlign: 'center',
                                transition: 'all 0.15s ease',
                                boxShadow: isSelected ? '0 4px 12px rgba(15, 23, 42, 0.08)' : 'none'
                            }
                        },
                            e('div', { style: { fontSize: '14px', marginBottom: '2px' } }, w.icon),
                            e('div', { style: { fontSize: '13px', fontWeight: '800' } }, w.label),
                            e('div', { style: { fontSize: '10px', color: '#64748b', marginTop: '2px' } }, w.serves),
                            e('div', { style: { fontSize: '11.5px', fontWeight: '800', color: '#0f172a', marginTop: '3px' } }, '₹' + ((typeof window.getDishFlavourPrice === 'function' && flavour) ? window.getDishFlavourPrice(dish, flavour, w.key) : ((typeof window.getWeightPrice === 'function') ? window.getWeightPrice(dish, w.key) : Number(dish.price || 499))))
                        );
                    })
                )
            ) : e('div', {
                style: {
                    background: '#ffffff',
                    border: '1px solid rgba(15, 23, 42, 0.05)',
                    borderRadius: '18px',
                    padding: '13px 16px',
                    marginBottom: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)'
                }
            },
                e('div', { style: { display: 'flex', alignItems: 'center', gap: '12px' } },
                    e('span', { style: { fontSize: '20px', width: '38px', height: '38px', borderRadius: '12px', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 } }, isBento ? '🍱' : '📦'),
                    e('div', null,
                        e('div', { style: { fontSize: '13.5px', fontWeight: '700', color: '#0f172a' } }, isBento ? 'Bento Box Cake (Single Size)' : 'Standard Unit'),
                        e('div', { style: { fontSize: '11.5px', color: '#64748b', fontWeight: '500', marginTop: '1px' } }, isBento ? 'Personal mini cake (1–2 servings)' : 'Fixed standard portion')
                    )
                ),
                e('div', { style: { fontSize: '16px', fontWeight: '800', color: '#0f172a' } }, `₹${basePrice}`)
            ),

            // Section 2: Preferences (Eggless & Cooling Cake)
            e('div', {
                style: {
                    display: 'grid',
                    gridTemplateColumns: hasCooling ? '1fr 1fr' : '1fr',
                    gap: '10px',
                    marginBottom: '14px'
                }
            },
                // Eggless Card
                e('div', {
                    onClick: () => setIsEggless(!isEggless),
                    style: {
                        padding: '12px 14px',
                        borderRadius: '16px',
                        border: isEggless ? '1.5px solid #16a34a' : '1px solid rgba(15, 23, 42, 0.05)',
                        background: isEggless ? '#f0fdf4' : '#ffffff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)'
                    }
                },
                    e('div', null,
                        e('div', { style: { fontSize: '13px', fontWeight: '700', color: isEggless ? '#15803d' : '#0f172a' } }, '🌱 100% Eggless'),
                        e('div', { style: { fontSize: '11px', color: '#64748b', marginTop: '2px' } }, isEggless ? 'Pure veg enabled' : 'Tap to switch to pure veg')
                    ),
                    e('input', { type: 'checkbox', checked: isEggless, readOnly: true, style: { width: '18px', height: '18px', accentColor: '#16a34a', cursor: 'pointer' } })
                ),

                // Cooling Cake Card (rendered independently whenever hasCooling is enabled)
                hasCooling && e('div', {
                    onClick: () => handleToggleCooling(!isCooling),
                    style: {
                        padding: '12px 14px',
                        borderRadius: '16px',
                        border: isCooling ? '1.5px solid #0284c7' : '1px solid rgba(15, 23, 42, 0.05)',
                        background: isCooling ? '#f0f9ff' : '#ffffff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)'
                    }
                },
                    e('div', null,
                        e('div', { style: { fontSize: '13px', fontWeight: '700', color: isCooling ? '#0369a1' : '#0f172a' } }, '❄️ Cooling Cake'),
                        e('div', { style: { fontSize: '11px', color: '#64748b', marginTop: '2px' } }, isCooling ? `+₹${coolingPrice} (15 Flavours)` : 'Tap for Chilled')
                    ),
                    e('input', { type: 'checkbox', checked: isCooling, readOnly: true, style: { width: '18px', height: '18px', accentColor: '#0284c7', cursor: 'pointer' } })
                )
            ),

            // Section 3: Flavour Selector (Clean Grouped White Card)
            dish.has_flavours !== false && e('div', { id: 'reactFlavoursSection', style: { marginBottom: '14px' } },
                e('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px', marginBottom: '8px' } },
                    e('span', { style: { fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.7px' } }, 'Choose Cake Flavour'),
                    e('span', {
                        style: {
                            fontSize: '11px',
                            fontWeight: '700',
                            padding: '3px 9px',
                            borderRadius: '999px',
                            background: !flavour ? '#fef2f2' : '#ffffff',
                            color: !flavour ? '#dc2626' : '#475569',
                            border: !flavour ? '1px solid #fecaca' : '1px solid #e2e8f0'
                        }
                    }, !flavour ? 'Required' : (isCooling ? '15 Cooling Flavours' : '5 Normal Flavours'))
                ),
                !flavour && e('div', {
                    style: {
                        background: '#fffbeb',
                        border: '1px solid #fde68a',
                        borderRadius: '12px',
                        padding: '9px 12px',
                        marginBottom: '10px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        fontSize: '12px',
                        fontWeight: '600',
                        color: '#92400e'
                    }
                },
                    e('span', { style: { fontSize: '15px' } }, '👇'),
                    e('span', null, 'Tap a cake flavour below to continue')
                ),
                e('div', { style: { display: 'flex', flexDirection: 'column', background: '#ffffff', borderRadius: '18px', border: '1px solid rgba(15, 23, 42, 0.05)', overflow: 'hidden', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)' } },
                    activeFlavoursList.map((f, fIdx) => {
                        const isSelected = flavour && (flavour.toLowerCase() === f.name.toLowerCase());
                        const fExtra = (typeof window.getFlavourExtraPrice === 'function') 
                            ? window.getFlavourExtraPrice(dish, f.name, weightKey) 
                            : (f.extraPrice || 0);
                        const fTotal = Math.round(basePrice + coolingPrice + fExtra + egglessPrice);
                        return e('div', {
                            key: f.name,
                            onClick: () => setFlavour(f.name),
                            style: {
                                display: 'flex',
                                alignItems: 'center',
                                gap: '12px',
                                padding: '12px 14px',
                                borderBottom: fIdx < activeFlavoursList.length - 1 ? '1px solid #f1f5f9' : 'none',
                                background: isSelected ? '#f8fafc' : '#ffffff',
                                cursor: 'pointer',
                                transition: 'background 0.15s ease'
                            }
                        },
                            e('span', { style: { fontSize: '19px', width: '28px', textAlign: 'center', flexShrink: 0 } }, f.icon || '🎂'),
                            e('div', { style: { flex: 1, minWidth: 0 } },
                                e('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
                                    e('span', { style: { fontSize: '14px', fontWeight: isSelected ? '700' : '600', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, f.name),
                                    e('span', { style: { fontSize: '10px', fontWeight: '600', padding: '1px 6px', borderRadius: '999px', background: '#f1f5f9', color: '#64748b' } }, f.tier || f.tag)
                                )
                            ),
                            e('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 } },
                                e('div', { style: { textAlign: 'right' } },
                                    e('div', { style: { fontSize: '13.5px', fontWeight: '700', color: '#0f172a' } }, `₹${fTotal}`),
                                    e('div', { style: { fontSize: '10px', fontWeight: '600', color: fExtra > 0 ? '#64748b' : '#16a34a' } }, fExtra > 0 ? `+₹${fExtra}` : 'Included')
                                ),
                                e('input', {
                                    type: 'radio',
                                    name: 'reactFlavourPicker',
                                    checked: Boolean(isSelected),
                                    readOnly: true,
                                    style: { width: '17px', height: '17px', accentColor: '#0f172a', cursor: 'pointer' }
                                })
                            )
                        );
                    })
                )
            ),

            // Section 4: Live Message Preview on Cake Icing
            e('div', { style: { marginBottom: '16px' } },
                e('label', { style: { display: 'block', fontSize: '12px', fontWeight: '800', color: '#1e293b', marginBottom: '6px' } },
                    '✍️ Message on Cake Icing (Complimentary)'
                ),
                e('input', {
                    type: 'text',
                    value: message,
                    maxLength: 35,
                    placeholder: 'e.g. Happy Birthday Rahul! 🎂',
                    onChange: (ev) => setMessage(ev.target.value),
                    style: {
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1.5px solid #cbd5e1',
                        fontSize: '13px',
                        outline: 'none',
                        boxSizing: 'border-box'
                    }
                }),
                message.trim() && e('div', {
                    style: {
                        marginTop: '8px',
                        padding: '8px 12px',
                        background: 'linear-gradient(135deg, #fdf4ff, #fae8ff)',
                        border: '1px dashed #d946ef',
                        borderRadius: '8px',
                        textAlign: 'center',
                        fontSize: '12px',
                        color: '#86198f',
                        fontWeight: '700'
                    }
                }, `✨ Preview on Cake: "${message.trim()}"`)
            ),

            // Section 5: Live Price Breakdown with Flavour Included
            e('div', {
                style: {
                    background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '10px 14px',
                    marginBottom: '16px'
                }
            },
                e('div', { style: { fontSize: '11.5px', color: '#64748b', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' } },
                    e('span', null, `🎂 Base Cake (${weightKey.replace('_', '.').toUpperCase()}): `, e('strong', { style: { color: '#0f172a' } }, `₹${basePrice}`)),
                    e('span', null, '•'),
                    e('span', null, `✨ Flavour (${flavour || 'None'}): `, e('strong', { style: { color: !flavour ? '#dc2626' : (flavourPrice > 0 ? '#db2777' : '#16a34a') } }, !flavour ? 'Not Selected (Required)' : (flavourPrice > 0 ? `+₹${flavourPrice}` : 'FREE (+₹0)'))),
                    coolingPrice > 0 && e('span', null, '•'),
                    coolingPrice > 0 && e('span', null, '❄️ Cooling: ', e('strong', { style: { color: '#0284c7' } }, `+₹${coolingPrice}`)),
                    egglessPrice > 0 && e('span', null, '•'),
                    egglessPrice > 0 && e('span', null, '🌱 Eggless: ', e('strong', { style: { color: '#16a34a' } }, `+₹${egglessPrice}`))
                ),
                e('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px dashed #cbd5e1', paddingTop: '6px', marginTop: '4px', fontSize: '12.5px', fontWeight: '800', color: '#1e293b' } },
                    e('span', null, !flavour ? 'Total Price (Select flavour below):' : `Total Price (with ${flavour} flavour):`),
                    e('span', { style: { fontSize: '16px', fontWeight: '900', color: '#7c5cfc' } }, !flavour ? `₹${totalPrice} + Flavour` : `₹${totalPrice}`)
                )
            ),

            // Footer with Live React Price and Add to Cart
            e('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '14px', borderTop: '1px solid #f1f5f9' } },
                e('div', null,
                    e('div', { style: { fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' } }, 'Customized Total'),
                    e('div', { style: { fontSize: '22px', fontWeight: '900', color: '#0f172a' } }, !flavour ? `₹${totalPrice}` : `₹${totalPrice}`)
                ),
                e('button', {
                    type: 'button',
                    disabled: !isFlavourChosen,
                    onClick: handleAddToCart,
                    style: {
                        background: !isFlavourChosen ? '#94a3b8' : (addedAnim ? '#16a34a' : 'linear-gradient(135deg, #7c5cfc, #6366f1)'),
                        color: '#ffffff',
                        border: 'none',
                        padding: '12px 24px',
                        borderRadius: '12px',
                        fontSize: '14px',
                        fontWeight: '800',
                        cursor: !isFlavourChosen ? 'not-allowed' : 'pointer',
                        opacity: !isFlavourChosen ? '0.7' : '1',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        boxShadow: !isFlavourChosen ? 'none' : '0 4px 16px rgba(124, 92, 252, 0.3)',
                        transition: 'all 0.2s ease',
                        transform: addedAnim ? 'scale(0.97)' : 'scale(1)'
                    }
                },
                    e('i', { className: !isFlavourChosen ? 'fa-solid fa-wand-magic-sparkles' : (addedAnim ? 'fa-solid fa-check' : 'fa-solid fa-cart-plus') }),
                    e('span', null, !isFlavourChosen ? 'CHOOSE A FLAVOUR' : (addedAnim ? 'ADDED TO CART!' : `ADD CUSTOM CAKE • ₹${totalPrice}`))
                )
            )
        );
    }

    // ==========================================
    // 2. REACT LIVE FLOATING CART STATUS ISLAND (Permanently disabled to eliminate duplicate small View Cart pill)
    // ==========================================
    function ReactCartIsland() {
        return null;
    }

    function purgeSmallCartIsland() {
        if (typeof document === 'undefined') return;
        const root = document.getElementById('reactCartIslandRoot');
        if (root) root.remove();
        document.querySelectorAll('[data-react-cart-island]').forEach(el => el.remove());
    }

    // Active immediate and deferred purge
    purgeSmallCartIsland();
    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', purgeSmallCartIsland);
        }
        window.addEventListener('load', purgeSmallCartIsland);
    }

    // ==========================================
    // 3. PUBLIC CHOCOLOOM REACT MOUNTING API
    // ==========================================
    window.ChocoloomReact = {
        CakeCustomizer: ReactCakeCustomizer,
        CartIsland: ReactCartIsland,

        mountCakeCustomizer: function(containerId, dishData, onAddCallback, initialOptions) {
            const container = document.getElementById(containerId);
            if (!container) return;
            if (window._cakeStudioRoot) {
                try {
                    window._cakeStudioRoot.unmount();
                } catch(e) {}
                window._cakeStudioRoot = null;
            }
            const root = createRoot(container);
            window._cakeStudioRoot = root;
            const opts = (initialOptions && typeof initialOptions === 'object') ? initialOptions : {};
            root.render(e(ReactCakeCustomizer, {
                dish: dishData,
                onAdd: onAddCallback,
                initialCooling: opts.initialCooling,
                initialWeightKey: opts.initialWeightKey,
                initialFlavour: opts.initialFlavour
            }));
            return root;
        },

        mountCartIsland: function(containerId = 'reactCartIslandRoot') {
            purgeSmallCartIsland();
            return null;
        }
    };

})(window);
