/**
 * Asistente de Chat Flotante con Inteligencia Artificial - La Norma Express
 * Desarrollado por: Desarrollador Frontend Senior
 * Consulta el asistente jurídico desde el servidor.
 */

document.addEventListener('DOMContentLoaded', () => {
    // Configuración del Endpoint del Chat (Servido por nuestro Backend Proxy)
    const CHAT_API_URL = '/api/chat';

    // Capturar elementos de la interfaz del chat
    const chatInputForm = document.querySelector('.legal-chat-input-area');
    const chatInputField = document.querySelector('.legal-chat-input');
    const chatMessagesContainer = document.querySelector('.legal-chat-messages');

    if (!chatInputForm || !chatInputField || !chatMessagesContainer) {
        console.warn("No se encontraron todos los elementos del chat flotante en el DOM.");
        return;
    }

    // Inyectar micro-animación premium para el indicador de escritura ("Escribiendo...")
    const style = document.createElement('style');
    style.textContent = `
        @keyframes dot-blink {
            0% { opacity: .2; }
            20% { opacity: 1; }
            100% { opacity: .2; }
        }
        .dot-typing {
            animation: dot-blink 1.4s infinite both;
            font-weight: bold;
            font-size: 1.2rem;
            line-height: 1;
        }
        .legal-chat-msg .msg-bubble {
            word-break: break-word;
            line-height: 1.5;
        }
        .legal-chat-msg .msg-bubble > p {
            margin: 0;
        }
        .legal-chat-msg .msg-bubble > p + p {
            margin-top: .65em;
        }
    `;
    document.head.appendChild(style);

    // Estado del chat
    let typingIndicator = null;

    /**
     * Obtiene la hora actual formateada en HH:MM
     */
    function obtenerHoraActual() {
        const ahora = new Date();
        const horas = ahora.getHours().toString().padStart(2, '0');
        const minutos = ahora.getMinutes().toString().padStart(2, '0');
        return `${horas}:${minutos}`;
    }

    /**
     * Agrega un globo de mensaje a la ventana del chat
     */
    function agregarMensaje(texto, esUsuario = false) {
        const msgDiv = document.createElement('div');
        msgDiv.className = `legal-chat-msg ${esUsuario ? 'user-msg' : 'bot-msg'}`;
        
        // Convertir saltos de línea y formatear un marcado básico para negritas
        const textoFormateado = formatearTexto(texto);

        msgDiv.innerHTML = `
            <div class="msg-bubble">${textoFormateado}</div>
            <span class="msg-time">${obtenerHoraActual()}</span>
        `;
        
        chatMessagesContainer.appendChild(msgDiv);
        chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
    }

    /**
     * Formatea texto plano a HTML básico (negritas y saltos de línea)
     */
    function formatearTexto(texto) {
        return texto.trim().split(/\r?\n(?:[ \t]*\r?\n)+/).map(block => {
            const html = block
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
                .replace(/\*(.*?)\*/g, "<em>$1</em>")
                .replace(/\r?\n/g, "<br>");
            return '<p>' + html + '</p>';
        }).join('');
    }

    /**
     * Muestra el indicador de "Escribiendo..." con animación
     */
    function mostrarCargando() {
        if (typingIndicator) return;
        
        typingIndicator = document.createElement('div');
        typingIndicator.className = 'legal-chat-msg bot-msg';
        typingIndicator.innerHTML = `
            <div class="msg-bubble" style="display: flex; align-items: center; gap: 4px; padding: 10px 16px;">
                <span>Pensando</span>
                <span class="dot-typing">.</span>
                <span class="dot-typing" style="animation-delay: 0.2s;">.</span>
                <span class="dot-typing" style="animation-delay: 0.4s;">.</span>
            </div>
            <span class="msg-time">Ahora</span>
        `;
        chatMessagesContainer.appendChild(typingIndicator);
        chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
    }

    /**
     * Elimina el indicador de carga
     */
    function ocultarCargando() {
        if (typingIndicator) {
            typingIndicator.remove();
            typingIndicator = null;
        }
    }

    const historyKey = 'lne-legal-chat-history';
    const openKey = 'lne-legal-chat-open';
    const chatToggle = document.getElementById('legal-chat-toggle');
    const sendButton = chatInputForm.querySelector('button[type="submit"]');
    let history = [];
    let sending = false;

    try {
        const stored = JSON.parse(sessionStorage.getItem(historyKey) || '[]');
        if (Array.isArray(stored)) history = stored.filter(turn =>
            typeof turn?.text === 'string' && ['user', 'model'].includes(turn.role)
        ).slice(-6);
        if (chatToggle) chatToggle.checked = sessionStorage.getItem(openKey) === 'true';
    } catch (_) { /* Storage can be unavailable in private browsing. */ }

    history.forEach(turn => agregarMensaje(turn.text, turn.role === 'user'));
    chatToggle?.addEventListener('change', () => {
        try { sessionStorage.setItem(openKey, String(chatToggle.checked)); } catch (_) {}
    });

    function remember(turn) {
        history.push(turn);
        const counts = { user: 0, model: 0 };
        history = history.reverse().filter(item => ++counts[item.role] <= 3).reverse();
        try { sessionStorage.setItem(historyKey, JSON.stringify(history)); } catch (_) {}
    }

    function currentContext() {
        const active = document.querySelector('#formacion-topic-modal.active #formacion-topic-modal-body, .standalone-law-paper, .intro-titulo, #formacion-course-title, main h1');
        const course = document.getElementById('formacion-course-title')?.textContent;
        let visibleText = active?.innerText || '';
        const frame = active?.querySelector('iframe');
        try { visibleText = frame?.contentDocument?.body?.innerText || visibleText; } catch (_) {}
        return [course, visibleText].filter(Boolean).join('\n').slice(0, 1500);
    }

    async function procesarYEnviar() {
        stopDictation(true);
        dictationStatus.textContent = '';
        const question = chatInputField.value.trim().slice(0, 1800);
        if (!question || sending) return;
        sending = true;
        sendButton.disabled = true;
        const path = location.pathname;
        const prompt = { question, path, context: currentContext(), history: [...history] };
        agregarMensaje(question, true);
        remember({ role: 'user', text: question, path });
        chatInputField.value = '';
        mostrarCargando();

        try {
            const response = await fetch(CHAT_API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(prompt),
                signal: AbortSignal.timeout(20000)
            });
            if (!response.ok) throw new Error('Consulta no disponible.');
            const data = await response.json();
            const answer = data.candidates?.[0]?.content?.parts?.filter(part => !part.thought)
                .map(part => part.text).filter(Boolean).join('\n');
            if (!answer) throw new Error('El asistente devolvió una respuesta vacía.');
            ocultarCargando();
            agregarMensaje(answer, false);
            remember({ role: 'model', text: answer, path });
        } catch (_) {
            ocultarCargando();
            agregarMensaje('El asistente no pudo responder. Intenta de nuevo.', false);
        } finally {
            sending = false;
            sendButton.disabled = false;
        }
    }

    const chatPanel = chatInputForm.closest('.legal-chat-window');
    const expandButton = chatPanel.querySelector('.legal-chat-expand-btn');
    expandButton?.addEventListener('click', () => {
        const atBottom = chatMessagesContainer.scrollHeight - chatMessagesContainer.clientHeight - chatMessagesContainer.scrollTop < 40;
        const expanded = chatPanel.classList.toggle('is-expanded');
        const label = expanded ? 'Restaurar altura del chat' : 'Ampliar chat';
        expandButton.setAttribute('aria-pressed', String(expanded));
        expandButton.setAttribute('aria-label', label);
        expandButton.title = label;
        if (atBottom) requestAnimationFrame(() => { chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight; });
    });

    const microphone = chatInputForm.querySelector('.legal-chat-mic-btn');
    const dictationStatus = chatPanel.querySelector('.legal-chat-dictation-status');
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    let dictation = null;

    if (microphone) microphone.hidden = !SpeechRecognition;

    function finishDictation(session, status = '') {
        if (dictation !== session) return;
        dictation = null;
        clearTimeout(session.timer);
        chatPanel.style.removeProperty('--chat-voice-scale');
        microphone.setAttribute('aria-pressed', 'false');
        microphone.setAttribute('aria-label', 'Dictar consulta');
        microphone.title = 'Dictar consulta';
        chatPanel.classList.remove('is-dictating');
        dictationStatus.textContent = status;
    }

    function stopDictation(cancel = false) {
        const session = dictation;
        if (!session) return;
        if (cancel) {
            finishDictation(session);
            try { session.recognition.abort(); } catch (_) {}
            return;
        }
        if (session.stopping) return;
        session.stopping = true;
        clearTimeout(session.timer);
        session.timer = setTimeout(() => stopDictation(true), 2500);
        try { session.recognition.stop(); } catch (_) { finishDictation(session); }
    }

    microphone?.addEventListener('click', () => {
        if (dictation) { stopDictation(); return; }
        if (!SpeechRecognition) return;
        const recognition = new SpeechRecognition();
        recognition.lang = 'es-PE';
        recognition.interimResults = true;
        recognition.continuous = true;
        const session = { recognition, draft: chatInputField.value.trimEnd(), stopping: false };
        dictation = session;
        dictationStatus.textContent = 'Activando…';
        microphone.setAttribute('aria-pressed', 'true');
        microphone.setAttribute('aria-label', 'Detener dictado');
        microphone.title = 'Detener dictado';

        function expireDictation() {
            finishDictation(session, 'Dictado sin respuesta');
            try { recognition.abort(); } catch (_) {}
        }

        recognition.onstart = () => {
            if (dictation !== session || session.stopping) return;
            dictationStatus.textContent = 'Escuchando…';
            chatPanel.classList.add('is-dictating');
            clearTimeout(session.timer);
            session.timer = setTimeout(expireDictation, 12000);
        };
        function showVoiceActivity(scale) {
            if (dictation === session && !session.stopping) chatPanel.style.setProperty('--chat-voice-scale', scale);
        }
        recognition.onspeechstart = () => showVoiceActivity('1.35');
        recognition.onspeechend = () => showVoiceActivity('.66');
        recognition.onresult = event => {
            if (dictation !== session) return;
            const speech = Array.from(event.results, result => result[0]?.transcript?.trim()).filter(Boolean).join(' ');
            if (!speech) return;
            clearTimeout(session.timer);
            const parts = [session.draft, speech].filter(Boolean);
            chatInputField.value = parts.join(' ').slice(0, 1800);
        };
        recognition.onerror = event => {
            const status = {
                'not-allowed': 'Micrófono sin permiso',
                'audio-capture': 'Micrófono no disponible',
                'no-speech': 'No se detectó voz',
                network: 'Dictado sin conexión'
            };
            finishDictation(session, event.error === 'aborted' ? '' : status[event.error] || 'Dictado no disponible');
        };
        recognition.onend = () => finishDictation(session);
        session.timer = setTimeout(expireDictation, 12000);
        try { recognition.start(); } catch (_) { finishDictation(session, 'Dictado no disponible'); }
    });
    chatInputField.addEventListener('input', () => {
        stopDictation(true);
        dictationStatus.textContent = '';
    });
    chatToggle?.addEventListener('change', () => { if (!chatToggle.checked) stopDictation(true); });
    window.addEventListener('pagehide', () => stopDictation(true));

    // Escuchar el evento de envío del formulario de chat
    chatInputForm.addEventListener('submit', (e) => {
        e.preventDefault();
        procesarYEnviar();
    });

    // Controlar el teclado en el textarea (Enter envía, Shift+Enter hace salto de línea)
    chatInputField.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            procesarYEnviar();
        }
    });
});
