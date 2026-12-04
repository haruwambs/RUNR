const SUPABASE_URL = 'https://mjgonhnasldwvpnjelpy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_hTP-bf3xYNY6Wm9LVg6syw__r1UALpS';
const CLOUDINARY_CLOUD_NAME = 'js0fisdx';
const CLOUDINARY_PRESET = 'runr_videos';

const sbClient = (() => {
    try {
        if (window.supabase && typeof window.supabase.createClient === 'function') {
            return window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        }
    } catch (e) {
        console.warn('Supabase init failed:', e);
    }
    return null;
})();

const app = {
    state: {
        user: null,
        currentQuest: null,
        chatChannel: null,
        sizeTier: 'lite',
        serviceFilter: null,
        quests: [
            { id: 'demo-1', title: 'Shoprite Groceries', pickup_location: 'Arcades Mall', dropoff_location: 'Kabulonga', price: 45, description: '[LITE] Groceries' },
            { id: 'demo-2', title: 'Mini Fridge Delivery', pickup_location: 'Cairo Rd', dropoff_location: 'Woodlands', price: 180, description: '[DRIVER] Appliance' }
        ],
        products: [
            { id: 'p-1', title: 'Zambeef Farm Chicken (2kg)', price: 135 },
            { id: 'p-2', title: 'Local Raw Honey (750ml)', price: 85 }
        ],
        videos: [],
        wallet: {
            balance: 1250,
            week: 750,
            today: 200,
            done: 12,
            floatOn: true,
            txns: [
                { title: 'Payout from Shoprite quest', meta: 'Today • 14:32', amount: 150, icon: 'shopping-bag' },
                { title: 'Float used', meta: 'Today • 12:10', amount: -200, icon: 'credit-card' }
            ]
        },
        localMessages: {}
    },

    esc(val) {
        return String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    safeUrl(url) {
        if (!url) return '';
        try {
            const u = new URL(url, window.location.origin);
            return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
        } catch {
            return '';
        }
    },

    icons() {
        try {
            if (window.lucide && typeof window.lucide.createIcons === 'function') {
                window.lucide.createIcons();
            }
        } catch {}
    },

    init() {
        this.loadTheme();
        this.loadWallet();
        this.bindEvents();
        this.icons();
        this.initAuth();
    },

    bindEvents() {
        document.getElementById('btn-google-login')?.addEventListener('click', () => this.loginWithGoogle());
        document.getElementById('btn-dev-login')?.addEventListener('click', () => this.devLogin());
        document.getElementById('btn-logout')?.addEventListener('click', () => this.logout());

        document.getElementById('btn-hamburger')?.addEventListener('click', () => this.toggleDrawer());
        document.getElementById('sidebar-backdrop')?.addEventListener('click', () => this.closeDrawer());

        document.querySelectorAll('[data-nav]').forEach(el => {
            el.addEventListener('click', () => {
                const target = el.getAttribute('data-nav');
                if (target) this.navigate(target);
            });
        });

        document.getElementById('quest-search')?.addEventListener('input', () => this.renderQuests());
        document.getElementById('btn-clear-search')?.addEventListener('click', () => {
            const inp = document.getElementById('quest-search');
            if (inp) inp.value = '';
            this.state.serviceFilter = null;
            this.renderQuests();
        });

        document.getElementById('card-lite')?.addEventListener('click', () => {
            this.state.serviceFilter = this.state.serviceFilter === 'lite' ? null : 'lite';
            this.renderQuests();
            this.toast(this.state.serviceFilter ? 'Showing RUNR LITE quests' : 'Showing all quests');
        });

        document.getElementById('card-driver')?.addEventListener('click', () => {
            this.state.serviceFilter = this.state.serviceFilter === 'driver' ? null : 'driver';
            this.renderQuests();
            this.toast(this.state.serviceFilter ? 'Showing RUNR DRIVER quests' : 'Showing all quests');
        });

        document.querySelectorAll('#size-options .route-box').forEach(box => {
            box.addEventListener('click', () => this.selectSize(box));
        });

        document.getElementById('post-quest-form')?.addEventListener('submit', e => this.postQuest(e));

        document.getElementById('float-toggle')?.addEventListener('click', () => this.toggleFloat());
        document.getElementById('btn-topup')?.addEventListener('click', () => this.topUp());

        document.getElementById('btn-edit-phone')?.addEventListener('click', () => this.updatePhone());
        document.getElementById('btn-open-payment')?.addEventListener('click', () => this.openModal('payment-modal'));
        document.getElementById('btn-cancel-payment')?.addEventListener('click', () => this.closeModal('payment-modal'));
        document.getElementById('btn-submit-payment')?.addEventListener('click', () => this.submitPayment());

        document.getElementById('tab-products')?.addEventListener('click', () => this.switchMarketTab('products'));
        document.getElementById('tab-videos')?.addEventListener('click', () => this.switchMarketTab('videos'));

        document.getElementById('btn-open-product')?.addEventListener('click', () => this.openModal('product-modal'));
        document.getElementById('btn-cancel-product')?.addEventListener('click', () => this.closeModal('product-modal'));
        document.getElementById('product-form')?.addEventListener('submit', e => this.submitProduct(e));

        document.getElementById('btn-open-video')?.addEventListener('click', () => this.openModal('video-upload-modal'));
        document.getElementById('btn-cancel-video')?.addEventListener('click', () => this.closeModal('video-upload-modal'));
        document.getElementById('video-upload-trigger')?.addEventListener('click', () => {
            document.getElementById('video-file')?.click();
        });
        document.getElementById('video-file')?.addEventListener('change', e => {
            const nameEl = document.getElementById('video-file-name');
            const f = e.target.files?.[0];
            if (nameEl && f) nameEl.textContent = f.name;
        });
        document.getElementById('video-form')?.addEventListener('submit', e => this.submitVideo(e));

        document.getElementById('btn-back-inbox')?.addEventListener('click', () => this.showMessagesInbox());
        document.getElementById('chat-form')?.addEventListener('submit', e => this.sendMessage(e));

        document.getElementById('setting-theme')?.addEventListener('click', () => this.toggleTheme());

        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', e => {
                if (e.target === modal) modal.classList.remove('active');
            });
        });
    },

    async initAuth() {
        if (!sbClient) {
            document.getElementById('screen-auth').style.display = 'flex';
            return;
        }
        try {
            const { data } = await sbClient.auth.getSession();
            if (data?.session?.user) {
                await this.setUser(data.session.user);
                this.showMainApp();
            } else {
                document.getElementById('screen-auth').style.display = 'flex';
            }

            sbClient.auth.onAuthStateChange(async (event, session) => {
                if (event === 'SIGNED_IN' && session?.user) {
                    await this.setUser(session.user);
                    this.showMainApp();
                } else if (event === 'SIGNED_OUT') {
                    this.state.user = null;
                    this.clearChatChannel();
                    document.getElementById('main-app').style.display = 'none';
                    document.getElementById('screen-auth').style.display = 'flex';
                }
            });
        } catch (err) {
            console.warn('Auth session check:', err);
            document.getElementById('screen-auth').style.display = 'flex';
        }
    },

    async setUser(authUser) {
        const fallbackName = authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'RUNR User';
        let profile = { id: authUser.id, name: fallbackName, phone: null };

        if (sbClient) {
            try {
                const { data } = await sbClient.from('users').select('*').eq('id', authUser.id).maybeSingle();
                if (data) {
                    profile = data;
                } else {
                    const { data: created } = await sbClient
                        .from('users')
                        .insert([{ id: authUser.id, name: fallbackName, phone: null }])
                        .select()
                        .maybeSingle();
                    if (created) profile = created;
                }
            } catch {}
        }

        this.state.user = profile;
        document.getElementById('profile-name').textContent = profile.name;
        document.getElementById('profile-phone').textContent = profile.phone || 'No phone set';
        document.getElementById('userDisplay').textContent = profile.name;

        const avatarUrl = this.safeUrl(authUser.user_metadata?.avatar_url);
        if (avatarUrl) {
            document.getElementById('profile-avatar').innerHTML = `<img src="${this.esc(avatarUrl)}" alt="Avatar">`;
        }

        if (!profile.phone) {
            setTimeout(() => {
                const phone = prompt('Enter your phone number so RUNRs can reach you (e.g., 0970000000):');
                if (phone && phone.trim().length >= 8) {
                    const clean = phone.trim();
                    profile.phone = clean;
                    document.getElementById('profile-phone').textContent = clean;
                    if (sbClient) sbClient.from('users').update({ phone: clean }).eq('id', authUser.id);
                    this.toast('Phone number saved!');
                }
            }, 600);
        }
    },

    showMainApp() {
        document.getElementById('screen-auth').style.display = 'none';
        document.getElementById('main-app').style.display = 'flex';
        this.navigate('home');
    },

    async loginWithGoogle() {
        if (!sbClient) return this.toast('Supabase unavailable');
        this.toast('Connecting to Google...');
        const { error } = await sbClient.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: window.location.origin + window.location.pathname }
        });
        if (error) this.toast('Login failed: ' + error.message);
    },

    async devLogin() {
        const phone = '0970000000';
        const email = `${phone}@runr.zm`;
        const password = 'runr-dev-password';
        const fallbackUser = { id: 'dev-user', name: 'Dev User', phone };

        if (!sbClient) {
            this.state.user = fallbackUser;
            document.getElementById('profile-name').textContent = fallbackUser.name;
            document.getElementById('profile-phone').textContent = phone;
            document.getElementById('userDisplay').textContent = fallbackUser.name;
            this.showMainApp();
            return;
        }

        this.toast('Logging in as Dev...');
        try {
            let { data, error } = await sbClient.auth.signInWithPassword({ email, password });

            if (error) {
                const up = await sbClient.auth.signUp({ email, password });
                if (up.error) {
                    this.toast('Dev mode active: ' + up.error.message);
                    this.state.user = fallbackUser;
                    document.getElementById('profile-name').textContent = fallbackUser.name;
                    document.getElementById('profile-phone').textContent = phone;
                    document.getElementById('userDisplay').textContent = fallbackUser.name;
                    this.showMainApp();
                    return;
                }
                data = up.data;
            }

            if (data?.user) {
                await this.setUser(data.user);
            } else {
                this.state.user = fallbackUser;
                document.getElementById('profile-name').textContent = fallbackUser.name;
                document.getElementById('profile-phone').textContent = phone;
                document.getElementById('userDisplay').textContent = fallbackUser.name;
            }
            this.showMainApp();
        } catch (err) {
            this.toast('Dev mode active: ' + (err?.message || 'offline'));
            this.state.user = fallbackUser;
            document.getElementById('profile-name').textContent = fallbackUser.name;
            document.getElementById('profile-phone').textContent = phone;
            document.getElementById('userDisplay').textContent = fallbackUser.name;
            this.showMainApp();
        }
    },

    async logout() {
        this.closeDrawer();
        this.clearChatChannel();
        if (sbClient) {
            try { await sbClient.auth.signOut(); } catch {}
        }
        this.state.user = null;
        document.getElementById('main-app').style.display = 'none';
        document.getElementById('screen-auth').style.display = 'flex';
    },

    toggleDrawer() {
        document.getElementById('main-sidebar')?.classList.toggle('open');
        document.getElementById('sidebar-backdrop')?.classList.toggle('open');
    },

    closeDrawer() {
        document.getElementById('main-sidebar')?.classList.remove('open');
        document.getElementById('sidebar-backdrop')?.classList.remove('open');
    },

    navigate(pageId) {
        this.closeDrawer();
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        document.getElementById(pageId)?.classList.add('active');

        document.querySelectorAll('.sidebar-nav button').forEach(b => b.classList.remove('active'));
        document.getElementById(`side-${pageId}`)?.classList.add('active');

        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        document.getElementById(`nav-${pageId}`)?.classList.add('active');

        if (pageId !== 'messages') this.clearChatChannel();

        if (pageId === 'home') this.loadQuests();
        if (pageId === 'wallet') this.renderWallet();
        if (pageId === 'messages') this.showMessagesInbox();
        if (pageId === 'marketplace') this.loadMarketplace();
        if (pageId === 'profile') this.updateProfileCount();

        this.icons();
    },

    toggleTheme() {
        const current = document.documentElement.getAttribute('data-theme') || 'light';
        const next = current === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('runr-theme', next);
        document.getElementById('theme-toggle')?.classList.toggle('on', next === 'dark');
    },

    loadTheme() {
        const saved = localStorage.getItem('runr-theme') || 'light';
        document.documentElement.setAttribute('data-theme', saved);
        document.getElementById('theme-toggle')?.classList.toggle('on', saved === 'dark');
    },

    selectSize(el) {
        const parent = el.parentElement;
        parent.querySelectorAll('.route-box').forEach(b => {
            b.classList.remove('active');
            b.querySelector('.check-icon')?.remove();
        });
        el.classList.add('active');
        el.insertAdjacentHTML('beforeend', '<i data-lucide="check-circle" class="check-icon"></i>');

        const tier = el.getAttribute('data-size') || 'lite';
        this.state.sizeTier = tier;
        const sug = document.getElementById('suggested-price');
        if (sug) sug.textContent = tier === 'driver' ? 'K150' : 'K45';
        this.icons();
    },

    async postQuest(e) {
        e.preventDefault();
        if (!this.state.user) return this.toast('Please log in first');

        const form = e.target;
        const pickup = form.pickup.value.trim();
        const dropoff = form.dropoff.value.trim();
        const price = parseInt(form.price.value, 10);
        if (!pickup || !dropoff || Number.isNaN(price) || price < 10) {
            return this.toast('Enter pickup, drop-off, and price (min K10)');
        }

        const quest = {
            id: `q-${Date.now()}`,
            hirer_id: this.state.user.id,
            title: 'Errand Request',
            description: `[${this.state.sizeTier.toUpperCase()}] From ${pickup} to ${dropoff}`,
            price,
            status: 'open',
            pickup_location: pickup,
            dropoff_location: dropoff
        };

        if (sbClient && this.state.user.id !== 'dev-user') {
            try {
                const { data, error } = await sbClient.from('quests').insert([{
                    hirer_id: quest.hirer_id,
                    title: quest.title,
                    description: quest.description,
                    price: quest.price,
                    status: quest.status,
                    pickup_location: quest.pickup_location,
                    dropoff_location: quest.dropoff_location
                }]).select().maybeSingle();
                if (!error && data) quest.id = data.id;
            } catch {}
        }

        this.state.quests.unshift(quest);
        form.reset();
        this.toast('Quest posted successfully!');
        this.navigate('home');
    },

    async loadQuests() {
        if (sbClient) {
            try {
                const { data, error } = await sbClient
                    .from('quests')
                    .select('*')
                    .eq('status', 'open')
                    .order('created_at', { ascending: false });
                if (!error && Array.isArray(data) && data.length > 0) {
                    this.state.quests = data;
                }
            } catch {}
        }
        this.renderQuests();
    },

    renderQuests() {
        const container = document.getElementById('quest-list-container');
        if (!container) return;

        const qText = (document.getElementById('quest-search')?.value || '').trim().toLowerCase();
        const clearBtn = document.getElementById('btn-clear-search');
        if (clearBtn) clearBtn.style.display = (qText || this.state.serviceFilter) ? 'inline-block' : 'none';

        const heading = document.getElementById('live-quests-heading');
        if (heading) {
            heading.textContent = this.state.serviceFilter
                ? `Live Quests • ${this.state.serviceFilter === 'driver' ? 'RUNR DRIVER' : 'RUNR LITE'}`
                : 'Live Quests';
        }

        const list = this.state.quests.filter(q => {
            const isDriver = (q.description || '').toLowerCase().includes('[driver]') || Number(q.price) >= 120;
            if (this.state.serviceFilter === 'driver' && !isDriver) return false;
            if (this.state.serviceFilter === 'lite' && isDriver) return false;
            if (!qText) return true;
            return (
                (q.title || '').toLowerCase().includes(qText) ||
                (q.pickup_location || '').toLowerCase().includes(qText) ||
                (q.dropoff_location || '').toLowerCase().includes(qText) ||
                String(q.price || '').includes(qText)
            );
        });

        if (list.length === 0) {
            container.innerHTML = `<div class="empty-state-box"><i data-lucide="clipboard-list"></i><h4>No active quests</h4><p class="text-muted">Be the first to post one!</p></div>`;
        } else {
            container.innerHTML = list.map(q => {
                const isDriver = (q.description || '').toLowerCase().includes('[driver]') || Number(q.price) >= 120;
                return `
                    <div class="quest-item" data-quest-id="${this.esc(q.id)}">
                        <div class="quest-icon ${isDriver ? 'blue' : ''}"><i data-lucide="${isDriver ? 'car' : 'shopping-bag'}"></i></div>
                        <div class="quest-info">
                            <h4>${this.esc(q.title || 'Errand Request')} <span class="badge-pill ${isDriver ? '' : 'lite'}">${isDriver ? 'DRIVER' : 'LITE'}</span></h4>
                            <p>${this.esc(q.pickup_location)} → ${this.esc(q.dropoff_location)}</p>
                        </div>
                        <div class="quest-price">K${Number(q.price) || 0}</div>
                    </div>
                `;
            }).join('');

            container.querySelectorAll('.quest-item').forEach(item => {
                item.addEventListener('click', () => {
                    const id = item.getAttribute('data-quest-id');
                    if (id) this.openChat(id);
                });
            });
        }
        this.icons();
    },

    updateProfileCount() {
        if (!this.state.user) return;
        const count = this.state.quests.filter(q => q.hirer_id === this.state.user.id).length;
        const el = document.getElementById('profile-quests');
        if (el) el.textContent = String(count);
    },

    updatePhone() {
        if (!this.state.user) return this.toast('Log in first');
        const next = prompt('Enter phone number:', this.state.user.phone || '+260');
        if (!next || next.trim().length < 8) return;
        const clean = next.trim();
        this.state.user.phone = clean;
        document.getElementById('profile-phone').textContent = clean;
        if (sbClient && this.state.user.id !== 'dev-user') {
            sbClient.from('users').update({ phone: clean }).eq('id', this.state.user.id);
        }
        this.toast('Phone updated');
    },

    loadWallet() {
        try {
            const saved = JSON.parse(localStorage.getItem('runr-wallet-v1') || 'null');
            if (saved) this.state.wallet = { ...this.state.wallet, ...saved };
        } catch {}
    },

    saveWallet() {
        try {
            localStorage.setItem('runr-wallet-v1', JSON.stringify(this.state.wallet));
        } catch {}
    },

    toggleFloat() {
        this.state.wallet.floatOn = !this.state.wallet.floatOn;
        document.getElementById('float-toggle')?.classList.toggle('on', this.state.wallet.floatOn);
        this.saveWallet();
        this.toast(this.state.wallet.floatOn ? 'Float Model active' : 'Float Model off');
    },

    topUp() {
        this.state.wallet.balance += 100;
        this.state.wallet.txns.unshift({ title: 'MoMo Top-Up', meta: 'Just now', amount: 100, icon: 'wallet' });
        this.saveWallet();
        this.renderWallet();
        this.toast('Added K100 to wallet');
    },

    renderWallet() {
        const w = this.state.wallet;
        document.getElementById('wallet-balance').textContent = `K${w.balance.toLocaleString()}`;
        document.getElementById('stat-week').textContent = `K${w.week.toLocaleString()}`;
        document.getElementById('stat-today').textContent = `K${w.today.toLocaleString()}`;
        document.getElementById('stat-quests-done').textContent = String(w.done);
        document.getElementById('float-toggle')?.classList.toggle('on', w.floatOn);

        const listEl = document.getElementById('wallet-transactions');
        if (!listEl) return;
        listEl.innerHTML = w.txns.map((t, i) => {
            const pos = t.amount >= 0;
            const border = i < w.txns.length - 1 ? 'border-bottom:1px solid var(--border);' : '';
            const bg = pos ? 'background:var(--green-light); color:var(--green);' : 'background:var(--blue-light); color:var(--blue);';
            return `
                <div style="display:flex; align-items:center; gap:12px; padding:12px 0; ${border}">
                    <div style="${bg} padding:10px; border-radius:10px;"><i data-lucide="${this.esc(t.icon)}"></i></div>
                    <div style="flex:1;"><h4 style="font-size:13px;">${this.esc(t.title)}</h4><p style="font-size:11px; color:var(--text-muted);">${this.esc(t.meta)}</p></div>
                    <div style="font-size:14px; font-weight:800; color:${pos ? 'var(--green)' : 'var(--text)'};">${pos ? '+' : '-'}K${Math.abs(t.amount)}</div>
                </div>
            `;
        }).join('');
        this.icons();
    },

    clearChatChannel() {
        if (this.state.chatChannel && sbClient) {
            sbClient.removeChannel(this.state.chatChannel);
            this.state.chatChannel = null;
        }
    },

    showMessagesInbox() {
        this.clearChatChannel();
        this.state.currentQuest = null;
        document.getElementById('messages-heading').textContent = 'Messages';
        document.getElementById('btn-back-inbox').style.display = 'none';
        document.getElementById('messages-inbox').style.display = 'block';
        document.getElementById('messages-room').style.display = 'none';

        const threads = document.getElementById('chat-threads');
        if (!threads) return;

        if (!this.state.quests.length) {
            threads.innerHTML = `<div class="empty-state-box"><i data-lucide="message-square"></i><h4>No active chats</h4><p class="text-muted">Accept a quest to start chatting.</p></div>`;
        } else {
            threads.innerHTML = this.state.quests.map(q => `
                <div class="quest-item" data-chat-id="${this.esc(q.id)}">
                    <div class="quest-icon blue"><i data-lucide="message-square"></i></div>
                    <div class="quest-info">
                        <h4>${this.esc(q.title || 'Errand Request')}</h4>
                        <p>${this.esc(q.pickup_location)} → ${this.esc(q.dropoff_location)}</p>
                    </div>
                    <div class="quest-price">K${Number(q.price) || 0}</div>
                </div>
            `).join('');

            threads.querySelectorAll('[data-chat-id]').forEach(el => {
                el.addEventListener('click', () => this.openChat(el.getAttribute('data-chat-id')));
            });
        }
        this.icons();
    },

    async openChat(questId) {
        this.state.currentQuest = questId;
        this.navigate('messages');

        document.getElementById('messages-heading').textContent = 'Quest Chat';
        document.getElementById('btn-back-inbox').style.display = 'inline-flex';
        document.getElementById('messages-inbox').style.display = 'none';
        document.getElementById('messages-room').style.display = 'block';

        const box = document.getElementById('chat-messages');
        box.innerHTML = `<div class="text-muted mt-4" style="text-align:center;">No messages yet. Say hello!</div>`;

        const localList = this.state.localMessages[questId] || [];
        if (localList.length) {
            box.innerHTML = '';
            localList.forEach(m => this.appendBubble(box, m.text, m.sent));
        }

        if (sbClient && !String(questId).startsWith('demo-')) {
            try {
                const { data: msgs } = await sbClient
                    .from('messages')
                    .select('*')
                    .eq('quest_id', questId)
                    .order('created_at', { ascending: true });

                if (Array.isArray(msgs) && msgs.length) {
                    box.innerHTML = '';
                    msgs.forEach(m => this.appendBubble(box, m.message, m.sender_id === this.state.user?.id));
                }

                this.clearChatChannel();
                this.state.chatChannel = sbClient
                    .channel(`runr-chat-${questId}`)
                    .on('postgres_changes', {
                        event: 'INSERT',
                        schema: 'public',
                        table: 'messages',
                        filter: `quest_id=eq.${questId}`
                    }, payload => {
                        const row = payload.new;
                        if (!row || row.sender_id === this.state.user?.id) return;
                        if (box.querySelector('.text-muted')) box.innerHTML = '';
                        this.appendBubble(box, row.message, false);
                    })
                    .subscribe();
            } catch {}
        }

        box.scrollTop = box.scrollHeight;
        this.icons();
    },

    appendBubble(box, text, sent) {
        const bg = sent ? 'var(--blue)' : 'var(--white)';
        const color = sent ? 'white' : 'var(--text)';
        const align = sent ? 'flex-end' : 'flex-start';
        box.insertAdjacentHTML(
            'beforeend',
            `<div style="max-width:80%; padding:12px 16px; border-radius:16px; background:${bg}; color:${color}; align-self:${align}; font-size:14px; box-shadow:var(--shadow-sm);">${this.esc(text)}</div>`
        );
    },

    async sendMessage(e) {
        e.preventDefault();
        if (!this.state.user) return this.toast('Log in first');
        const input = document.getElementById('chat-input');
        const text = input.value.trim();
        const qid = this.state.currentQuest;
        if (!text || !qid) return;
        input.value = '';

        const box = document.getElementById('chat-messages');
        if (box.querySelector('.text-muted')) box.innerHTML = '';
        this.appendBubble(box, text, true);
        box.scrollTop = box.scrollHeight;

        if (!this.state.localMessages[qid]) this.state.localMessages[qid] = [];
        this.state.localMessages[qid].push({ text, sent: true });

        if (sbClient && !String(qid).startsWith('demo-') && this.state.user.id !== 'dev-user') {
            try {
                await sbClient.from('messages').insert([{
                    quest_id: qid,
                    sender_id: this.state.user.id,
                    message: text
                }]);
            } catch {}
        }
    },

    openModal(id) { document.getElementById(id)?.classList.add('active'); },
    closeModal(id) { document.getElementById(id)?.classList.remove('active'); },

    async submitPayment() {
        if (!this.state.user) return this.toast('Log in first');
        const txn = document.getElementById('txn-id').value.trim();
        if (!txn) return this.toast('Enter Transaction ID');

        if (sbClient && this.state.user.id !== 'dev-user') {
            try {
                const { error } = await sbClient.from('subscriptions').insert([{
                    user_id: this.state.user.id,
                    transaction_id: txn,
                    status: 'pending'
                }]);
                if (error) return this.toast(error.message);
            } catch {}
        }

        document.getElementById('txn-id').value = '';
        this.closeModal('payment-modal');
        this.toast('Payment submitted for approval!');
    },

    async submitProduct(e) {
        e.preventDefault();
        if (!this.state.user) return this.toast('Log in first');
        const form = e.target;
        const title = form.title.value.trim();
        const price = parseInt(form.price.value, 10);
        if (!title || Number.isNaN(price) || price <= 0) return this.toast('Enter valid title and price');

        const item = { id: `p-${Date.now()}`, title, price };
        if (sbClient && this.state.user.id !== 'dev-user') {
            try {
                const { data, error } = await sbClient.from('products').insert([{
                    user_id: this.state.user.id,
                    title,
                    price
                }]).select().maybeSingle();
                if (!error && data) item.id = data.id;
            } catch {}
        }

        this.state.products.unshift(item);
        form.reset();
        this.closeModal('product-modal');
        this.switchMarketTab('products');
        this.toast('Item added to marketplace!');
    },

    switchMarketTab(tab) {
        const isProd = tab === 'products';
        document.getElementById('market-products-container').style.display = isProd ? 'grid' : 'none';
        document.getElementById('market-videos-container').style.display = isProd ? 'none' : 'grid';

        const pBtn = document.getElementById('tab-products');
        const vBtn = document.getElementById('tab-videos');
        if (pBtn && vBtn) {
            pBtn.className = isProd ? 'btn-primary flex-1' : 'btn-outline flex-1';
            vBtn.className = isProd ? 'btn-outline flex-1' : 'btn-primary flex-1';
        }

        if (isProd) this.renderProducts();
        else this.loadVideos();
        this.icons();
    },

    async submitVideo(e) {
        e.preventDefault();
        if (!this.state.user) return this.toast('Log in first');
        const form = e.target;
        const file = form.video_file.files?.[0];
        if (!file) return this.toast('Select a video');
        if (file.size > 50 * 1024 * 1024) return this.toast('Video too large. Max 50MB.');

        const btn = document.getElementById('btn-submit-video');
        btn.disabled = true;
        this.toast('Uploading to Cloudinary...');

        const fd = new FormData();
        fd.append('file', file);
        fd.append('upload_preset', CLOUDINARY_PRESET);

        try {
            const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`, {
                method: 'POST',
                body: fd
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error.message);

            const videoUrl = this.safeUrl(data.secure_url);
            if (!videoUrl) throw new Error('Invalid video URL');

            const videoEntry = {
                id: `v-${Date.now()}`,
                title: form.title.value.trim(),
                price: parseInt(form.price.value, 10),
                video_url: videoUrl
            };

            if (sbClient && this.state.user.id !== 'dev-user') {
                const { error } = await sbClient.from('videos').insert([{
                    user_id: this.state.user.id,
                    title: videoEntry.title,
                    price: videoEntry.price,
                    video_url: videoEntry.video_url
                }]);
                if (error) throw error;
            }

            this.state.videos.unshift(videoEntry);
            form.reset();
            document.getElementById('video-file-name').textContent = 'Select Video File';
            this.closeModal('video-upload-modal');
            this.switchMarketTab('videos');
            this.toast('Video posted successfully!');
        } catch (err) {
            this.toast('Error: ' + err.message);
        } finally {
            btn.disabled = false;
        }
    },

    async loadMarketplace() {
        if (sbClient) {
            try {
                const { data } = await sbClient.from('products').select('*').order('created_at', { ascending: false });
                if (Array.isArray(data) && data.length) this.state.products = data;
            } catch {}
        }
        this.renderProducts();
        await this.loadVideos();
        this.icons();
    },

    renderProducts() {
        const pContainer = document.getElementById('market-products-container');
        if (!pContainer) return;

        if (!this.state.products.length) {
            pContainer.innerHTML = `<div class="empty-state-box"><h4>No products yet</h4></div>`;
        } else {
            pContainer.innerHTML = this.state.products.map(p => `
                <div class="quest-item">
                    <div class="quest-icon blue"><i data-lucide="image"></i></div>
                    <div class="quest-info"><h4>${this.esc(p.title)}</h4><p class="quest-price">K${Number(p.price) || 0}</p></div>
                </div>
            `).join('');
        }
        this.icons();
    },

    async loadVideos() {
        if (sbClient) {
            try {
                const { data } = await sbClient.from('videos').select('*').order('created_at', { ascending: false });
                if (Array.isArray(data) && data.length) this.state.videos = data;
            } catch {}
        }

        const vContainer = document.getElementById('market-videos-container');
        if (!vContainer) return;

        if (!this.state.videos.length) {
            vContainer.innerHTML = `<div class="empty-state-box"><h4>No videos yet</h4><p class="text-muted">Be the first shop to post!</p></div>`;
        } else {
            vContainer.innerHTML = this.state.videos.map(v => {
                const src = this.safeUrl(v.video_url);
                return `
                    <div style="background:var(--white); border-radius:16px; border:1px solid var(--border); overflow:hidden;">
                        ${src ? `<video src="${this.esc(src)}" style="width:100%; height:200px; object-fit:cover;" controls playsinline></video>` : ''}
                        <div style="padding:16px; display:flex; justify-content:space-between; align-items:center;">
                            <h4 style="font-size:15px; font-weight:700;">${this.esc(v.title)}</h4>
                            <span style="font-size:16px; font-weight:800; color:var(--blue);">K${Number(v.price) || 0}</span>
                        </div>
                    </div>
                `;
            }).join('');
        }
        this.icons();
    },

    toast(msg) {
        document.querySelectorAll('.toast').forEach(t => t.remove());
        const el = document.createElement('div');
        el.className = 'toast';
        el.textContent = msg;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 3000);
    }
};

window.app = app;

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => app.init());
} else {
    app.init();
}
