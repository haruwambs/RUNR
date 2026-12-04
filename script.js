// ==================== SUPABASE & CLOUDINARY CONFIG ====================
const SUPABASE_URL = 'https://mjgonhnasldwvpnjelpy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_hTP-bf3xYNY6Wm9LVg6syw__r1UALpS';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const CLOUDINARY_CLOUD_NAME = 'js0fisdx';
const CLOUDINARY_PRESET = 'runr_videos';

const app = {
    state: {
        user: null,
        currentQuest: null,
        chatChannel: null,
        quests: [],
        serviceFilter: null,
        selectedService: 'lite',
        walletBalance: 1250,
        earnedWeek: 750,
        earnedToday: 200,
        questsDone: 12,
        floatEnabled: true,
        transactions: [
            { id: 'tx1', title: 'Payout from Shoprite quest', meta: 'Today • 14:32', amount: 150, type: 'credit', icon: 'shopping-bag' },
            { id: 'tx2', title: 'Float used', meta: 'Today • 12:10', amount: -200, type: 'debit', icon: 'credit-card' }
        ]
    },

    sanitize(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    safeUrl(url) {
        if (!url) return '';
        try {
            const parsed = new URL(url, window.location.origin);
            return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '';
        } catch {
            return '';
        }
    },

    async init() {
        this.loadTheme();
        this.loadWalletState();
        this.setGreeting();
        if (window.lucide) lucide.createIcons();

        try {
            const { data: { session } } = await sb.auth.getSession();
            if (session?.user) {
                await this.setUser(session.user);
                this.showApp();
            } else {
                document.getElementById('screen-auth').style.display = 'flex';
            }

            sb.auth.onAuthStateChange(async (event, session) => {
                if (event === 'SIGNED_IN' && session?.user) {
                    await this.setUser(session.user);
                    this.showApp();
                } else if (event === 'SIGNED_OUT') {
                    this.state.user = null;
                    this.cleanupChat();
                    document.getElementById('main-app').style.display = 'none';
                    document.getElementById('screen-auth').style.display = 'flex';
                }
            });
        } catch (err) {
            console.error('Auth init error:', err);
            document.getElementById('screen-auth').style.display = 'flex';
        }
    },

    setGreeting() {
        const hour = new Date().getHours();
        const el = document.getElementById('greeting-title');
        if (!el) return;
        if (hour < 12) el.textContent = 'Good morning 👋';
        else if (hour < 18) el.textContent = 'Good afternoon 👋';
        else el.textContent = 'Good evening 👋';
    },

    toggleSidebar() {
        document.getElementById('main-sidebar')?.classList.toggle('open');
        document.getElementById('sidebar-backdrop')?.classList.toggle('open');
    },

    closeSidebar() {
        document.getElementById('main-sidebar')?.classList.remove('open');
        document.getElementById('sidebar-backdrop')?.classList.remove('open');
    },

    async setUser(authUser) {
        const { data } = await sb.from('users').select('*').eq('id', authUser.id).maybeSingle();

        if (data) {
            this.state.user = data;

            if (!data.phone) {
                setTimeout(() => {
                    const phone = prompt('Please enter your phone number so RUNRs can contact you (e.g., 0970000000):');
                    if (phone && phone.trim().length >= 8) {
                        const cleanPhone = phone.trim();
                        sb.from('users').update({ phone: cleanPhone }).eq('id', authUser.id).then(({ error }) => {
                            if (!error) {
                                this.toast('Phone number saved!');
                                data.phone = cleanPhone;
                                document.getElementById('profile-phone').textContent = cleanPhone;
                            }
                        });
                    }
                }, 800);
            }

            document.getElementById('profile-name').textContent = data.name || authUser.email;
            document.getElementById('profile-phone').textContent = data.phone || 'No phone set';
            document.getElementById('userDisplay').textContent = data.name || authUser.email;
        } else {
            const defaultName = authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'RUNR User';
            const { data: newUser } = await sb
                .from('users')
                .insert([{ id: authUser.id, name: defaultName, phone: null }])
                .select()
                .maybeSingle();

            this.state.user = newUser || { id: authUser.id, name: defaultName, phone: null };
            document.getElementById('profile-name').textContent = this.state.user.name;
            document.getElementById('profile-phone').textContent = 'No phone set';
            document.getElementById('userDisplay').textContent = this.state.user.name;
        }

        const avatarUrl = this.safeUrl(authUser.user_metadata?.avatar_url);
        if (avatarUrl) {
            document.getElementById('profile-avatar').innerHTML = `<img src="${this.sanitize(avatarUrl)}" alt="Avatar">`;
        }
    },

    async editPhone() {
        if (!this.state.user) return this.toast('Log in first');
        const nextPhone = prompt('Enter your phone number:', this.state.user.phone || '+260');
        if (!nextPhone || nextPhone.trim().length < 8) return;

        const cleanPhone = nextPhone.trim();
        const { error } = await sb.from('users').update({ phone: cleanPhone }).eq('id', this.state.user.id);
        if (error) return this.toast(error.message);

        this.state.user.phone = cleanPhone;
        document.getElementById('profile-phone').textContent = cleanPhone;
        this.toast('Phone updated!');
    },

    showApp() {
        document.getElementById('screen-auth').style.display = 'none';
        document.getElementById('main-app').style.display = 'flex';
        this.navigate('home');
    },

    async loginWithGoogle() {
        this.toast('Connecting to Google...');
        const { error } = await sb.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: window.location.origin + window.location.pathname
            }
        });
        if (error) this.toast('Google login failed: ' + error.message);
    },

    async devLogin() {
        const phone = '0970000000';
        this.toast('Logging in as Dev...');
        const email = `${phone}@runr.zm`;
        const password = 'runr-dev-password';

        let { data, error } = await sb.auth.signInWithPassword({ email, password });

        if (error && error.message.toLowerCase().includes('invalid login')) {
            const { data: signUpData, error: signUpError } = await sb.auth.signUp({ email, password });
            if (signUpError) return this.toast(signUpError.message);
            data = signUpData;
        }

        if (data?.user) {
            const { data: userData } = await sb.from('users').select('*').eq('id', data.user.id).maybeSingle();
            if (!userData) {
                await sb.from('users').insert([{ id: data.user.id, phone, name: 'Dev User' }]);
            }
            await this.setUser(data.user);
            this.showApp();
        }
    },

    async logout() {
        this.closeSidebar();
        await sb.auth.signOut();
    },

    cleanupChat() {
        if (this.state.chatChannel) {
            sb.removeChannel(this.state.chatChannel);
            this.state.chatChannel = null;
        }
    },

    navigate(screenId) {
        this.closeSidebar();
        document.querySelectorAll('.page').forEach(el => el.classList.remove('active'));
        const target = document.getElementById(screenId);
        if (target) target.classList.add('active');

        document.querySelectorAll('.sidebar-nav button').forEach(el => el.classList.remove('active'));
        document.getElementById(`side-${screenId}`)?.classList.add('active');

        document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
        document.getElementById(`nav-${screenId}`)?.classList.add('active');

        if (screenId !== 'messages') {
            this.cleanupChat();
        }

        if (screenId === 'home') this.loadQuests();
        if (screenId === 'wallet') this.renderWallet();
        if (screenId === 'marketplace') this.loadMarketplace();
        if (screenId === 'messages') this.showInbox();
        if (screenId === 'profile') this.refreshProfileStats();

        if (window.lucide) lucide.createIcons();
    },

    toggleTheme() {
        const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('runr-theme', next);
        document.getElementById('theme-toggle')?.classList.toggle('on', next === 'dark');
    },

    loadTheme() {
        const saved = localStorage.getItem('runr-theme') || 'light';
        document.documentElement.setAttribute('data-theme', saved);
        setTimeout(() => {
            const toggle = document.getElementById('theme-toggle');
            if (toggle) toggle.classList.toggle('on', saved === 'dark');
        }, 50);
    },

    selectSize(el) {
        const parent = el.parentElement;
        Array.from(parent.children).forEach(child => child.classList.remove('active'));
        el.classList.add('active');
        parent.querySelectorAll('.check-icon').forEach(icon => icon.remove());
        el.insertAdjacentHTML('beforeend', '<i data-lucide="check-circle" class="check-icon"></i>');

        const service = el.getAttribute('data-service') || 'lite';
        this.state.selectedService = service;
        const suggestedEl = document.getElementById('suggested-price');
        if (suggestedEl) {
            suggestedEl.textContent = service === 'driver' ? 'K150' : 'K45';
        }
        if (window.lucide) lucide.createIcons();
    },

    selectServiceFilter(service) {
        this.state.serviceFilter = this.state.serviceFilter === service ? null : service;
        const heading = document.getElementById('quest-section-heading');
        const resetBtn = document.getElementById('clear-filter-btn');
        if (heading) {
            heading.textContent = this.state.serviceFilter
                ? `Live Quests (${this.state.serviceFilter === 'driver' ? 'RUNR DRIVER' : 'RUNR LITE'})`
                : 'Live Quests';
        }
        if (resetBtn) resetBtn.style.display = this.state.serviceFilter ? 'inline-block' : 'none';
        this.renderFilteredQuests();
    },

    clearQuestFilter() {
        this.state.serviceFilter = null;
        const input = document.getElementById('quest-search-input');
        if (input) input.value = '';
        const heading = document.getElementById('quest-section-heading');
        const resetBtn = document.getElementById('clear-filter-btn');
        if (heading) heading.textContent = 'Live Quests';
        if (resetBtn) resetBtn.style.display = 'none';
        this.renderFilteredQuests();
    },

    filterQuests() {
        const input = document.getElementById('quest-search-input');
        const resetBtn = document.getElementById('clear-filter-btn');
        if (resetBtn) {
            resetBtn.style.display = (input?.value.trim() || this.state.serviceFilter) ? 'inline-block' : 'none';
        }
        this.renderFilteredQuests();
    },

    async postQuest(e) {
        e.preventDefault();
        if (!this.state.user) return this.toast('Log in first');

        const form = e.target;
        const title = form.title.value.trim();
        const pickup = form.pickup.value.trim();
        const dropoff = form.dropoff.value.trim();
        const price = parseInt(form.price.value, 10);

        if (!title || !pickup || !dropoff || Number.isNaN(price) || price < 10) {
            return this.toast('Please fill all fields (minimum K10)');
        }

        const payload = {
            hirer_id: this.state.user.id,
            title,
            description: `[${this.state.selectedService.toUpperCase()}] From ${pickup} to ${dropoff}`,
            price,
            status: 'open',
            pickup_location: pickup,
            dropoff_location: dropoff
        };

        const { error } = await sb.from('quests').insert([payload]);
        if (error) return this.toast(error.message);

        form.reset();
        this.toast('Quest posted successfully!');
        this.navigate('home');
    },

    async loadQuests() {
        const container = document.getElementById('quest-list-container');
        const { data: quests, error } = await sb
            .from('quests')
            .select('*')
            .eq('status', 'open')
            .order('created_at', { ascending: false });

        if (error) {
            container.innerHTML = `<div class="empty-state" style="grid-column: 1/-1; text-align:center; padding:40px;"><h4>Could not load quests</h4><p class="text-muted">${this.sanitize(error.message)}</p></div>`;
            return;
        }

        this.state.quests = quests || [];
        this.renderFilteredQuests();
    },

    renderFilteredQuests() {
        const container = document.getElementById('quest-list-container');
        const query = (document.getElementById('quest-search-input')?.value || '').trim().toLowerCase();

        const filtered = this.state.quests.filter(q => {
            const desc = (q.description || '').toLowerCase();
            const isDriver = desc.includes('[driver]') || Number(q.price) >= 120;
            if (this.state.serviceFilter === 'driver' && !isDriver) return false;
            if (this.state.serviceFilter === 'lite' && isDriver) return false;

            if (!query) return true;
            return (
                (q.title || '').toLowerCase().includes(query) ||
                (q.pickup_location || '').toLowerCase().includes(query) ||
                (q.dropoff_location || '').toLowerCase().includes(query) ||
                String(q.price || '').includes(query)
            );
        });

        if (filtered.length === 0) {
            container.innerHTML = `<div class="empty-state" style="grid-column: 1/-1; text-align:center; padding:40px;"><i data-lucide="clipboard-list"></i><h4>No matching quests</h4><p class="text-muted">Try another search or post a new quest.</p></div>`;
        } else {
            container.innerHTML = filtered.map(q => {
                const isDriver = (q.description || '').toLowerCase().includes('[driver]') || Number(q.price) >= 120;
                return `
                    <div class="quest-item" onclick="app.openChat('${this.sanitize(q.id)}')">
                        <div class="quest-icon ${isDriver ? 'blue' : ''}"><i data-lucide="${isDriver ? 'car' : 'shopping-bag'}"></i></div>
                        <div class="quest-info">
                            <h4>${this.sanitize(q.title || 'Errand Request')} <span class="badge-pill ${isDriver ? '' : 'lite'}">${isDriver ? 'DRIVER' : 'LITE'}</span></h4>
                            <p>${this.sanitize(q.pickup_location)} → ${this.sanitize(q.dropoff_location)}</p>
                        </div>
                        <div class="quest-price">K${Number(q.price) || 0}</div>
                    </div>
                `;
            }).join('');
        }
        if (window.lucide) lucide.createIcons();
    },

    async refreshProfileStats() {
        if (!this.state.user) return;
        const { count } = await sb
            .from('quests')
            .select('*', { count: 'exact', head: true })
            .eq('hirer_id', this.state.user.id);

        const el = document.getElementById('profile-quest-count');
        if (el && typeof count === 'number') el.textContent = String(count);
    },

    loadWalletState() {
        try {
            const saved = JSON.parse(localStorage.getItem('runr-wallet') || 'null');
            if (saved) {
                this.state.walletBalance = saved.walletBalance ?? this.state.walletBalance;
                this.state.earnedWeek = saved.earnedWeek ?? this.state.earnedWeek;
                this.state.earnedToday = saved.earnedToday ?? this.state.earnedToday;
                this.state.questsDone = saved.questsDone ?? this.state.questsDone;
                this.state.floatEnabled = saved.floatEnabled ?? this.state.floatEnabled;
                if (Array.isArray(saved.transactions) && saved.transactions.length) {
                    this.state.transactions = saved.transactions;
                }
            }
        } catch {}
    },

    saveWalletState() {
        try {
            localStorage.setItem('runr-wallet', JSON.stringify({
                walletBalance: this.state.walletBalance,
                earnedWeek: this.state.earnedWeek,
                earnedToday: this.state.earnedToday,
                questsDone: this.state.questsDone,
                floatEnabled: this.state.floatEnabled,
                transactions: this.state.transactions.slice(0, 20)
            }));
        } catch {}
    },

    toggleFloat() {
        this.state.floatEnabled = !this.state.floatEnabled;
        document.getElementById('float-toggle')?.classList.toggle('on', this.state.floatEnabled);
        this.saveWalletState();
        this.toast(this.state.floatEnabled ? 'Float Model enabled (RUNR pays first)' : 'Float Model paused');
    },

    simulateTopUp() {
        this.state.walletBalance += 100;
        this.state.transactions.unshift({
            id: `tx-${Date.now()}`,
            title: 'Wallet Top-Up (MoMo)',
            meta: 'Just now',
            amount: 100,
            type: 'credit',
            icon: 'wallet'
        });
        this.saveWalletState();
        this.renderWallet();
        this.toast('Added K100 to wallet');
    },

    renderWallet() {
        document.getElementById('wallet-balance-display').textContent = `K${this.state.walletBalance.toLocaleString()}`;
        document.getElementById('stat-week').textContent = `K${this.state.earnedWeek.toLocaleString()}`;
        document.getElementById('stat-today').textContent = `K${this.state.earnedToday.toLocaleString()}`;
        document.getElementById('stat-done').textContent = String(this.state.questsDone);
        document.getElementById('float-toggle')?.classList.toggle('on', this.state.floatEnabled);

        const list = document.getElementById('transactions-list');
        if (!list) return;

        list.innerHTML = this.state.transactions.map((tx, idx) => {
            const isCredit = tx.amount >= 0;
            const borderStyle = idx < this.state.transactions.length - 1 ? 'border-bottom:1px solid var(--border);' : '';
            const iconBg = isCredit ? 'background:var(--green-light); color:var(--green);' : 'background:var(--blue-light); color:var(--blue);';
            return `
                <div class="transaction-item" style="display:flex; align-items:center; gap:12px; padding:12px 0; ${borderStyle}">
                    <div class="trans-icon" style="${iconBg} padding:10px; border-radius:10px;"><i data-lucide="${this.sanitize(tx.icon || 'banknote')}"></i></div>
                    <div style="flex:1;"><h4 style="font-size:13px;">${this.sanitize(tx.title)}</h4><p style="font-size:11px; color:var(--text-muted);">${this.sanitize(tx.meta)}</p></div>
                    <div style="font-size:14px; font-weight:800; color:${isCredit ? 'var(--green)' : 'var(--text)'};">${isCredit ? '+' : '-'}K${Math.abs(tx.amount)}</div>
                </div>
            `;
        }).join('');
        if (window.lucide) lucide.createIcons();
    },

    async showInbox() {
        this.cleanupChat();
        this.state.currentQuest = null;

        document.getElementById('messages-title').textContent = 'Messages';
        document.getElementById('back-to-inbox-btn').style.display = 'none';
        document.getElementById('chat-inbox-view').style.display = 'block';
        document.getElementById('chat-room-view').style.display = 'none';

        const list = document.getElementById('chat-threads-list');
        const quests = this.state.quests.length ? this.state.quests : [];

        if (quests.length === 0) {
            list.innerHTML = `<div class="empty-state" style="grid-column: 1/-1; text-align:center; padding:40px; border:1px dashed var(--border); border-radius:16px;"><i data-lucide="message-square"></i><h4>No active chats</h4><p class="text-muted">Tap any quest on Home to start chatting.</p></div>`;
        } else {
            list.innerHTML = quests.slice(0, 8).map(q => `
                <div class="quest-item" onclick="app.openChat('${this.sanitize(q.id)}')">
                    <div class="quest-icon blue"><i data-lucide="message-circle"></i></div>
                    <div class="quest-info">
                        <h4>${this.sanitize(q.title || 'Errand Request')}</h4>
                        <p>${this.sanitize(q.pickup_location)} → ${this.sanitize(q.dropoff_location)}</p>
                    </div>
                    <div class="quest-price">K${Number(q.price) || 0}</div>
                </div>
            `).join('');
        }
        if (window.lucide) lucide.createIcons();
    },

    async openChat(questId) {
        if (!questId) return;
        this.state.currentQuest = questId;
        this.navigate('messages');

        document.getElementById('messages-title').textContent = 'Quest Chat';
        document.getElementById('back-to-inbox-btn').style.display = 'inline-flex';
        document.getElementById('chat-inbox-view').style.display = 'none';
        document.getElementById('chat-room-view').style.display = 'block';

        const box = document.getElementById('chat-messages');
        box.innerHTML = `<div class="text-muted mt-4" style="text-align:center;">Loading messages...</div>`;

        const { data: msgs } = await sb
            .from('messages')
            .select('*')
            .eq('quest_id', questId)
            .order('created_at', { ascending: true });

        box.innerHTML = '';
        if (msgs && msgs.length > 0) {
            msgs.forEach(m => {
                const sent = m.sender_id === this.state.user?.id;
                const bg = sent ? 'var(--blue)' : 'var(--white)';
                const color = sent ? 'white' : 'var(--text)';
                const align = sent ? 'flex-end' : 'flex-start';
                box.innerHTML += `<div style="max-width:80%; padding:12px 16px; border-radius:16px; background:${bg}; color:${color}; align-self:${align}; font-size:14px; box-shadow:var(--shadow-sm);">${this.sanitize(m.message)}</div>`;
            });
        } else {
            box.innerHTML = `<div class="text-muted mt-4" style="text-align:center;">No messages yet. Say hello!</div>`;
        }
        box.scrollTop = box.scrollHeight;

        this.cleanupChat();
        this.state.chatChannel = sb
            .channel(`chat-${questId}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'messages',
                filter: `quest_id=eq.${questId}`
            }, payload => {
                const msg = payload.new;
                if (!msg || msg.sender_id === this.state.user?.id) return;
                if (box.querySelector('.text-muted')) box.innerHTML = '';
                box.innerHTML += `<div style="max-width:80%; padding:12px 16px; border-radius:16px; background:var(--white); color:var(--text); align-self:flex-start; font-size:14px; box-shadow:var(--shadow-sm);">${this.sanitize(msg.message)}</div>`;
                box.scrollTop = box.scrollHeight;
            })
            .subscribe();

        if (window.lucide) lucide.createIcons();
    },

    async sendMessage(e) {
        e.preventDefault();
        if (!this.state.user) return this.toast('Log in first');
        const input = document.getElementById('chat-input-field');
        const text = input.value.trim();
        if (!text || !this.state.currentQuest) return;
        input.value = '';

        const box = document.getElementById('chat-messages');
        if (box.querySelector('.text-muted')) box.innerHTML = '';
        box.innerHTML += `<div style="max-width:80%; padding:12px 16px; border-radius:16px; background:var(--blue); color:white; align-self:flex-end; font-size:14px;">${this.sanitize(text)}</div>`;
        box.scrollTop = box.scrollHeight;

        const { error } = await sb.from('messages').insert([{
            quest_id: this.state.currentQuest,
            sender_id: this.state.user.id,
            message: text
        }]);
        if (error) this.toast('Failed to send: ' + error.message);
    },

    backdropClose(event, modalId) {
        if (event.target.id === modalId) {
            document.getElementById(modalId)?.classList.remove('active');
        }
    },

    openPaymentModal() { document.getElementById('payment-modal').classList.add('active'); },
    closePaymentModal() { document.getElementById('payment-modal').classList.remove('active'); },

    async submitPayment() {
        if (!this.state.user) return this.toast('Log in first');
        const txn = document.getElementById('txn-id').value.trim();
        if (!txn) return this.toast('Enter Transaction ID');

        const { error } = await sb.from('subscriptions').insert([{
            user_id: this.state.user.id,
            transaction_id: txn,
            status: 'pending'
        }]);
        if (error) return this.toast(error.message);

        document.getElementById('txn-id').value = '';
        this.toast('Payment submitted for approval!');
        this.closePaymentModal();
    },

    openProductModal() { document.getElementById('product-modal').classList.add('active'); },
    closeProductModal() { document.getElementById('product-modal').classList.remove('active'); },

    async submitProduct(e) {
        e.preventDefault();
        if (!this.state.user) return this.toast('Log in first');
        const form = e.target;
        const title = form.title.value.trim();
        const price = parseInt(form.price.value, 10);
        if (!title || Number.isNaN(price) || price <= 0) return this.toast('Enter valid product details');

        const { error } = await sb.from('products').insert([{
            user_id: this.state.user.id,
            title,
            price
        }]);
        if (error) return this.toast(error.message);

        form.reset();
        this.closeProductModal();
        this.toast('Product listed!');
        this.switchMarketTab('products');
        this.loadMarketplace();
    },

    switchMarketTab(tab) {
        const isProducts = tab === 'products';
        document.getElementById('market-products-container').style.display = isProducts ? 'grid' : 'none';
        document.getElementById('market-videos-container').style.display = isProducts ? 'none' : 'grid';

        const prodBtn = document.getElementById('tab-products');
        const vidBtn = document.getElementById('tab-videos');
        if (prodBtn && vidBtn) {
            prodBtn.className = isProducts ? 'btn-primary' : 'btn-outline';
            vidBtn.className = isProducts ? 'btn-outline' : 'btn-primary';
            prodBtn.style.flex = '1';
            vidBtn.style.flex = '1';
        }

        if (!isProducts) this.loadVideos();
        if (window.lucide) lucide.createIcons();
    },

    updateVideoFileLabel(input) {
        const label = document.getElementById('video-file-label');
        if (label && input.files?.[0]) {
            label.textContent = input.files[0].name;
        }
    },

    openVideoUpload() { document.getElementById('video-upload-modal').classList.add('active'); },
    closeVideoUpload() { document.getElementById('video-upload-modal').classList.remove('active'); },

    async submitVideo(e) {
        e.preventDefault();
        if (!this.state.user) return this.toast('Log in first');

        const form = e.target;
        const submitBtn = document.getElementById('video-submit-btn');
        const file = form.video_file.files[0];
        if (!file) return this.toast('Select a video');
        if (file.size > 50 * 1024 * 1024) return this.toast('Video too large. Max 50MB.');

        submitBtn.disabled = true;
        this.toast('Uploading to Cloudinary...');

        const formData = new FormData();
        formData.append('file', file);
        formData.append('upload_preset', CLOUDINARY_PRESET);

        try {
            const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`, {
                method: 'POST',
                body: formData
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error.message);

            const safeVideoUrl = this.safeUrl(data.secure_url);
            if (!safeVideoUrl) throw new Error('Invalid video URL returned');

            this.toast('Saving to database...');
            const { error } = await sb.from('videos').insert([{
                user_id: this.state.user.id,
                title: form.title.value.trim(),
                price: parseInt(form.price.value, 10),
                video_url: safeVideoUrl
            }]);

            if (error) throw error;
            this.toast('Video posted successfully!');
            this.closeVideoUpload();
            form.reset();
            const label = document.getElementById('video-file-label');
            if (label) label.textContent = 'Select Video File (Max 50MB)';
            this.switchMarketTab('videos');
        } catch (err) {
            this.toast('Error: ' + err.message);
        } finally {
            submitBtn.disabled = false;
        }
    },

    async loadMarketplace() {
        const { data: products } = await sb.from('products').select('*').order('created_at', { ascending: false });
        const pContainer = document.getElementById('market-products-container');
        if (!products || products.length === 0) {
            pContainer.innerHTML = `<div class="empty-state" style="grid-column: 1/-1; text-align:center; padding:40px;"><h4>No products yet</h4><p class="text-muted">Tap "Add Item" to list a product.</p></div>`;
        } else {
            pContainer.innerHTML = products.map(p => `
                <div class="quest-item">
                    <div class="quest-icon blue"><i data-lucide="shopping-bag"></i></div>
                    <div class="quest-info"><h4>${this.sanitize(p.title)}</h4><p class="text-muted">Local Marketplace Item</p></div>
                    <div class="quest-price">K${Number(p.price) || 0}</div>
                </div>
            `).join('');
        }
        await this.loadVideos();
        if (window.lucide) lucide.createIcons();
    },

    async loadVideos() {
        const { data: videos } = await sb.from('videos').select('*').order('created_at', { ascending: false });
        const vContainer = document.getElementById('market-videos-container');

        if (!videos || videos.length === 0) {
            vContainer.innerHTML = `<div class="empty-state" style="grid-column: 1/-1; text-align:center; padding:40px;"><h4>No videos yet</h4><p class="text-muted">Be the first shop to post!</p></div>`;
        } else {
            vContainer.innerHTML = videos.map(v => {
                const src = this.safeUrl(v.video_url);
                return `
                    <div style="background:var(--white); border-radius:16px; border:1px solid var(--border); overflow:hidden;">
                        ${src ? `<video src="${this.sanitize(src)}" style="width:100%; height:200px; object-fit:cover;" controls playsinline preload="metadata"></video>` : ''}
                        <div style="padding:16px; display:flex; justify-content:space-between; align-items:center; gap:12px;">
                            <h4 style="font-size:15px; font-weight:700;">${this.sanitize(v.title)}</h4>
                            <span style="font-size:16px; font-weight:800; color:var(--blue); flex-shrink:0;">K${Number(v.price) || 0}</span>
                        </div>
                    </div>
                `;
            }).join('');
        }
        if (window.lucide) lucide.createIcons();
    },

    toast(msg) {
        document.querySelectorAll('.toast').forEach(t => t.remove());
        const t = document.createElement('div');
        t.className = 'toast';
        t.textContent = msg;
        document.body.appendChild(t);
        setTimeout(() => t.remove(), 3000);
    }
};

window.app = app;

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => app.init());
} else {
    app.init();
}
