
import { supabase } from './supabase.js';

// ------------------------------------------
// AUTHENTICATION ELEMENTS
// ------------------------------------------

const authScreen = document.getElementById('auth-screen');
const dashboard = document.getElementById('dashboard');

const authForm = document.getElementById('auth-form');
const loginTab = document.getElementById('login-tab');
const signupTab = document.getElementById('signup-tab');
const submitButton = document.getElementById('submit-button');
const message = document.getElementById('message');
const logoutButton = document.getElementById('logout-button');

let mode = 'login';

// ------------------------------------------
// SHOW / HIDE SCREENS
// ------------------------------------------

export function showLogin() {
    authScreen.hidden = false;
    dashboard.hidden = true;
}

// ------------------------------------------
// LOGIN / REGISTRATION
// ------------------------------------------

export function setupAuth(onLogin) {

    loginTab.addEventListener('click', () => {
        mode = 'login';

        loginTab.classList.add('active');
        signupTab.classList.remove('active');

        submitButton.textContent = 'Login';
        message.textContent = '';
    });

    signupTab.addEventListener('click', () => {
        mode = 'signup';

        signupTab.classList.add('active');
        loginTab.classList.remove('active');

        submitButton.textContent = 'Create account';
        message.textContent = '';
    });

    authForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;

        submitButton.disabled = true;
        message.textContent = 'Please wait...';

        try {
            let result;

            if (mode === 'signup') {
                result = await supabase.auth.signUp({
                    email,
                    password
                });
            } else {
                result = await supabase.auth.signInWithPassword({
                    email,
                    password
                });
            }

            if (result.error) throw result.error;

            if (mode === 'signup' && !result.data.session) {
                message.textContent =
                    'Account created! Check your email to confirm your account.';
            } else {
                message.textContent = '';
await onLogin(result.data.user);
            }

        } catch (error) {
            console.error('Authentication error:', error);
            message.textContent = error.message;

        } finally {
            submitButton.disabled = false;
        }
    });

    // ------------------------------------------
    // LOGOUT
    // ------------------------------------------

    logoutButton.addEventListener('click', async () => {
        logoutButton.disabled = true;

        try {
            const { error } = await supabase.auth.signOut();

            if (error) throw error;

        } catch (error) {
            console.error('Logout error:', error);

            const dashboardMessage =
                document.getElementById('dashboard-message');

            dashboardMessage.textContent = error.message;

        } finally {
            logoutButton.disabled = false;
        }
    });
}
