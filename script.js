// ==================== SECURITY & CONFIG ====================
const SUPABASE_URL = 'https://mjgonhnasldwvpnjelpy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_hTP-bf3xYNY6Wm9LVg6syw__r1UALpS';
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const CLOUDINARY_CLOUD_NAME = 'js0fisdx';
const CLOUDINARY_PRESET = 'runr_videos';

const app = {
    state: { user: null, currentQuest: null, chatChannel: null },

    sanitize(str) {
        if (!str) return '';
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },

    async init() {
        this.loadTheme();
        lucide.createIcons();
        
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
            await this.setUser(session.user);
            this.showApp();
        } else {
            document.getElementById('screen-auth').classList.add('active');
        }

        supabase.auth.onAuthStateChange(async (event, session) => {
            if (event === 'SIGNED_IN') {
                await this.setUser(session.user);
                this.showApp();
            } else if (event === 'SIGNED_OUT') {
                this.state.user = null;
                document.getElementById('main-app').style.display = 'none';
                document.getElementById('screen-auth').classList.add('active');
            }
        });
    },

    async setUser(authUser) {
        const { data } = await supabase.from('users').select('*').eq('id', authUser.id).single();
        if (data) {
            this.state.user = data;
            document.getElementById('profile-name').textContent = data.name || 'RUNR User';
            document.getElementById('profile-phone').textContent = data.phone || authUser.phone;
        }
    },

    showApp() {
        document.getElementById('screen-auth').classList.remove('active');
        document.getElementById('main-app').style.display = 'flex';
        this.navigate('home');
    },

    async devLogin() {
        // Simulates a login for testing without SMS
        const phone = document.getElementById('auth-phone').value || '0970000000';
        this.toast('Logging in as Dev...');
        
        // Try to sign up/sign in with a test email/password
        const email = `${phone.replace(/\s/g, '')}@runr.zm`;
        const password = 'runr-dev-password';
        
        let { data, error } = await supabase.auth.signInWithPassword({ email, password });
        
        if (error && error.message.includes('Invalid login')) {
            // Create account if doesn't exist
            const { data: signUpData, error: signUpError } = await supabase.auth.signUp({ email, password });
            if (signUpError) return this.toast(signUpError.message);
            data = signUpData;
        }
        
        if (data?.user) {
            // Ensure user exists in public table
            const { data: userData } = await supabase.from('users').select('*').eq('id', data.user.id).single();
            if (!userData) {
                await supabase.from('users').insert([{ id: data.user.id, phone: phone, name: 'Dev User' }]);
            }
            await this.setUser(data.user);
            this.showApp();
        }
    },

    async sendOTP() {
        const phone = document.getElementById('auth-phone').value.replace(/\s/g, '');
        if (phone.length < 9) return this.toast('Enter a valid phone number');
        
        this.toast('Sending SMS...');
        const { error } = await supabase.auth.signInWithOtp({ phone: `+260${phone}` });
        if (error) return this.toast(error.message);

        const otp = prompt('Enter the 6-digit OTP sent to your phone:');
        if (otp) {
            const { error: vError } = await supabase.auth.verifyOtp({ phone: `+260${phone}`, token: otp, type: 'sms' });
            if (vError) this.toast(vError.message);
        }
    },

    async logout() {
        await supabase.auth.signOut();
        location.reload();
    },

    navigate(screenId) {
        document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
        const target = document.getElementById(`screen-${screenId}`);
        if (target) target.classList.add('active');

        // Update sidebar active state
        document.querySelectorAll('.sidebar-nav button').forEach(el => el.classList.remove('active'));
        const sideNav = document.getElementById(`side-${screenId}`);
        if (sideNav) sideNav.classList.add('active');

        // Update mobile nav active state
        document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
        const mobileNav = document.getElementById(`nav-${screenId}`);
        if (mobileNav) mobileNav.classList.add('active');

        if (screenId !== 'questDetails' && this.state.chatChannel) {
            supabase.removeChannel(this.state.chatChannel);
            this.state.chatChannel = null;
        }

        if (screenId === 'home') this.loadQuests();
        if (screenId === 'marketplace') this.loadMarketplace();
        
        lucide.createIcons();
    },

    toggleTheme() {
        const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('runr-theme', next);
        document.getElementById('theme-toggle').classList.toggle('on', next === 'dark');
    },

    loadTheme() {
        const saved = localStorage.getItem('runr-theme') || 'light';
        document.documentElement.setAttribute('data-theme', saved);
        setTimeout(() => {
            const toggle = document.getElementById('theme-toggle');
            if (toggle) toggle.classList.toggle('on', saved === 'dark');
        }, 100);
    },

    selectSize(el) {
        const parent = el.parentElement;
        Array.from(parent.children).forEach(child => child.classList.remove('active'));
        el.classList.add('active');
        parent.querySelectorAll('.check-icon').forEach(icon => icon.remove());
        el.insertAdjacentHTML('beforeend', '<i data-lucide="check-circle" class="check-icon"></i>');
        lucide.createIcons();
    },

    async postQuest(e) {
        e.preventDefault();
        if (!this.state.user) return this.toast('Log in first');
        
        const pickup = e.target.pickup.value;
        const dropoff = e.target.dropoff.value;
        const price = e.target.price.value;
        
        const { error } = await supabase.from('quests').insert([{
            hirer_id: this.state.user.id,
            title: 'Errand Request',
            description: `From ${pickup} to ${dropoff}`,
            price: parseInt(price),
            status: 'open',
            pickup_location: pickup,
            dropoff_location: dropoff
        }]);

        if (error) return this.toast(error.message);
        this.toast('Quest posted successfully!');
        this.navigate('home');
    },

    async loadQuests() {
        const container = document.getElementById('quest-list-container');
        const { data: quests } = await supabase.from('quests').select('*').eq('status', 'open').order('created_at', { ascending: false });
        
        if (!quests || quests.length === 0) {
            container.innerHTML = `<div class="empty-state" style="grid-column: 1/-1;"><i data-lucide="clipboard-list"></i><h4>No active quests</h4><p>Be the first to post one!</p></div>`;
        } else {
            container.innerHTML = quests.map(q => `
                <div class="quest-item" onclick="app.openChat('${q.id}')">
                    <div class="quest-icon"><i data-lucide="shopping-bag"></i></div>
                    <div class="quest-info"><h4>${this.sanitize(q.title)}</h4><p>${this.sanitize(q.pickup_location)} → ${this.sanitize(q.dropoff_location)}</p></div>
                    <div class="quest-price">K${q.price}</div>
                </div>
            `).join('');
        }
        lucide.createIcons();
    },

    async openChat(questId) {
        this.state.currentQuest = questId;
        this.navigate('questDetails');
        
        const box = document.getElementById('chat-messages');
        box.innerHTML = `<div class="text-muted text-center mt-4">Loading messages...</div>`;

        const { data: msgs } = await supabase.from('messages').select('*').eq('quest_id', questId).order('created_at');
        box.innerHTML = '';
        if (msgs && msgs.length > 0) {
            msgs.forEach(m => {
                const cls = m.sender_id === this.state.user?.id ? 'sent' : 'received';
                box.innerHTML += `<div class="msg ${cls}">${this.sanitize(m.message)}</div>`;
            });
        } else {
            box.innerHTML = `<div class="text-muted text-center mt-4">No messages yet. Say hello!</div>`;
        }
        box.scrollTop = box.scrollHeight;
        
        if (this.state.chatChannel) supabase.removeChannel(this.state.chatChannel);
        this.state.chatChannel = supabase.channel(`chat-${questId}`)
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `quest_id=eq.${questId}` }, payload => {
                const msg = payload.new;
                if (msg.sender_id === this.state.user?.id) return;
                box.innerHTML += `<div class="msg received">${this.sanitize(msg.message)}</div>`;
                box.scrollTop = box.scrollHeight;
            }).subscribe();
    },

    async sendMessage(e) {
        e.preventDefault();
        const input = document.getElementById('chat-input-field');
        const text = input.value.trim();
        if (!text || !this.state.currentQuest) return;
        input.value = '';

        const box = document.getElementById('chat-messages');
        box.innerHTML += `<div class="msg sent">${this.sanitize(text)}</div>`;
        box.scrollTop = box.scrollHeight;

        await supabase.from('messages').insert([{
            quest_id: this.state.currentQuest,
            sender_id: this.state.user.id,
            message: text
        }]);
    },

    openPaymentModal() { document.getElementById('payment-modal').classList.add('active'); },
    closePaymentModal() { document.getElementById('payment-modal').classList.remove('active'); },
    
    async submitPayment() {
        const txn = document.getElementById('txn-id').value.trim();
        if (!txn) return this.toast('Enter Transaction ID');
        const { error } = await supabase.from('subscriptions').insert([{
            user_id: this.state.user.id, transaction_id: txn, status: 'pending'
        }]);
        if (error) return this.toast(error.message);
        this.toast('Payment submitted for approval!');
        this.closePaymentModal();
    },

    switchMarketTab(tab) {
        document.getElementById('market-products-container').style.display = tab === 'products' ? 'grid' : 'none';
        document.getElementById('market-videos-container').style.display = tab === 'videos' ? 'grid' : 'none';
        document.getElementById('tab-products').classList.toggle('active', tab === 'products');
        document.getElementById('tab-videos').classList.toggle('active', tab === 'videos');
        if (tab === 'videos') this.loadVideos();
        lucide.createIcons();
    },

    openVideoUpload() { document.getElementById('video-upload-modal').classList.add('active'); },
    closeVideoUpload() { document.getElementById('video-upload-modal').classList.remove('active'); },

    async submitVideo(e) {
        e.preventDefault();
        const form = e.target;
        const file = form.video_file.files[0];
        if (!file) return this.toast('Select a video');
        if (file.size > 50 * 1024 * 1024) return this.toast('Video too large. Max 50MB.');

        this.toast('Uploading to Cloudinary...');

        const formData = new FormData();
        formData.append('file', file);
        formData.append('upload_preset', CLOUDINARY_PRESET);

        try {
            const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`, { method: 'POST', body: formData });
            const data = await res.json();
            if (data.error) throw new Error(data.error.message);

            this.toast('Saving to database...');
            const { error } = await supabase.from('videos').insert([{
                user_id: this.state.user.id,
                title: form.title.value,
                price: parseInt(form.price.value),
                video_url: data.secure_url
            }]);

            if (error) throw error;
            this.toast('Video posted successfully!');
            this.closeVideoUpload();
            form.reset();
            this.switchMarketTab('videos');
        } catch (err) {
            this.toast('Error: ' + err.message);
        }
    },

    async loadMarketplace() {
        const { data: products } = await supabase.from('products').select('*');
        const pContainer = document.getElementById('market-products-container');
        if (!products || products.length === 0) {
            pContainer.innerHTML = `<div class="empty-state" style="grid-column: 1/-1;"><h4>No products yet</h4></div>`;
        } else {
            pContainer.innerHTML = products.map(p => `
                <div class="quest-item">
                    <div class="quest-icon blue"><i data-lucide="image"></i></div>
                    <div class="quest-info"><h4>${this.sanitize(p.title)}</h4><p class="quest-price">K${p.price}</p></div>
                </div>
            `).join('');
        }
        lucide.createIcons();
    },

    async loadVideos() {
        const { data: videos } = await supabase.from('videos').select('*').order('created_at', { ascending: false });
        const vContainer = document.getElementById('market-videos-container');
        
        if (!videos || videos.length === 0) {
            vContainer.innerHTML = `<div class="empty-state" style="grid-column: 1/-1;"><h4>No videos yet</h4><p>Be the first shop to post!</p></div>`;
        } else {
            vContainer.innerHTML = videos.map(v => `
                <div style="background:var(--white); border-radius:16px; border:1px solid var(--border); overflow:hidden;">
                    <video src="${v.video_url}" style="width:100%; height:200px; object-fit:cover;" controls playsinline></video>
                    <div style="padding:16px; display:flex; justify-content:space-between;">
                        <h4 style="font-size:15px; font-weight:700;">${this.sanitize(v.title)}</h4>
                        <span style="font-size:16px; font-weight:800; color:var(--blue);">K${v.price}</span>
                    </div>
                </div>
            `).join('');
        }
        lucide.createIcons();
    },

    toast(msg) {
        document.querySelectorAll('.toast').forEach(t => t.remove());
        const t = document.createElement('div');
        t.className = 'toast';
        t.textContent = msg;
        Object.assign(t.style, { position: 'fixed', bottom: '30px', left: '50%', transform: 'translateX(-50%)', background: '#111827', color: '#fff', padding: '12px 24px', borderRadius: '30px', fontSize: '14px', fontWeight: '600', zIndex: '9999', animation: 'fadeIn 0.3s ease', boxShadow: '0 10px 25px rgba(0,0,0,0.2)' });
        document.body.appendChild(t);
        setTimeout(() => t.remove(), 3000);
    }
};

document.addEventListener('DOMContentLoaded', () => app.init());
