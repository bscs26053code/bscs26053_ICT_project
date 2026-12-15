(() => {
  "use strict";

  const THEME_STORAGE_KEY = "pdf-chatbot-theme";

  const chatMain = document.getElementById("chat-main");
  const messageList = document.getElementById("message-list");
  const welcomeCard = document.getElementById("welcome-card");
  const starterButtons = document.querySelectorAll(".starter-chip");
  const composerForm = document.getElementById("composer-form");
  const inputEl = document.getElementById("chat-input");
  const sendBtn = document.getElementById("send-btn");
  const newChatBtn = document.getElementById("new-chat-btn");
  const themeToggleBtn = document.getElementById("theme-toggle-btn");

  let sessionId = createSessionId();
  let isLoading = false;

  function createSessionId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "session-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
  }

  function formatTime(date) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function scrollToBottom() {
    chatMain.scrollTop = chatMain.scrollHeight;
  }

  function resizeTextarea() {
    inputEl.style.height = "auto";
    inputEl.style.height = Math.min(inputEl.scrollHeight, 136) + "px";
  }

  function updateSendState() {
    const hasText = inputEl.value.trim().length > 0;
    sendBtn.disabled = isLoading || !hasText;
    sendBtn.setAttribute("aria-busy", String(isLoading));
    starterButtons.forEach((btn) => {
      btn.disabled = isLoading;
    });
  }

  function createBotAvatarSvg() {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const path = document.createElementNS(svgNS, "path");
    path.setAttribute(
      "d",
      "M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"
    );
    svg.appendChild(path);
    return svg;
  }

  function appendMessage(text, role, options = {}) {
    const { isError = false, isTyping = false } = options;

    const row = document.createElement("div");
    row.className = "message-row " + role + (isError ? " is-error" : "");

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.setAttribute("aria-hidden", "true");
    if (role === "user") {
      avatar.textContent = "You";
    } else {
      avatar.appendChild(createBotAvatarSvg());
    }

    const content = document.createElement("div");
    content.className = "message-content";

    const bubble = document.createElement("div");
    bubble.className = "bubble";

    if (isTyping) {
      bubble.setAttribute("aria-label", "Assistant is typing");
      const dots = document.createElement("div");
      dots.className = "typing-dots";
      for (let i = 0; i < 3; i += 1) {
        dots.appendChild(document.createElement("span"));
      }
      bubble.appendChild(dots);
    } else {
      bubble.textContent = text;
    }

    const meta = document.createElement("div");
    meta.className = "message-meta";
    const senderLabel = role === "user" ? "You" : isError ? "Notice" : "Assistant";
    meta.textContent = senderLabel + " • " + formatTime(new Date());

    content.appendChild(bubble);
    content.appendChild(meta);
    row.appendChild(avatar);
    row.appendChild(content);
    messageList.appendChild(row);

    scrollToBottom();
    return { row, bubble, meta };
  }

  function buildFriendlyError(error, statusCode) {
    if (statusCode) {
      if (statusCode >= 500) {
        return "The assistant ran into a server issue (HTTP " + statusCode + "). Please try again in a moment.";
      }
      return "Your request couldn't be processed (HTTP " + statusCode + "). Please try again.";
    }
    if (error && error.name === "TypeError") {
      return "Unable to reach the server. Make sure the backend is running and try again.";
    }
    return "Something went wrong while fetching the answer. Please try again.";
  }

  async function sendMessage(rawText) {
    const message = (typeof rawText === "string" ? rawText : inputEl.value).trim();
    if (!message || isLoading) {
      return;
    }

    if (welcomeCard && !welcomeCard.hidden) {
      welcomeCard.hidden = true;
    }

    appendMessage(message, "user");

    if (typeof rawText !== "string") {
      inputEl.value = "";
      resizeTextarea();
    }

    isLoading = true;
    updateSendState();

    const pending = appendMessage("", "bot", { isTyping: true });
    let statusCode = null;

    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message, session_id: sessionId })
      });

      if (!response.ok) {
        statusCode = response.status;
        throw new Error("Server error " + response.status);
      }

      const data = await response.json();
      if (!data || typeof data.answer !== "string") {
        throw new Error("Invalid response format");
      }

      pending.bubble.removeAttribute("aria-label");
      pending.bubble.textContent = data.answer.trim() || "No answer was returned.";
      pending.meta.textContent = "Assistant • " + formatTime(new Date());
    } catch (error) {
      pending.row.classList.add("is-error");
      pending.bubble.removeAttribute("aria-label");
      pending.bubble.textContent = buildFriendlyError(error, statusCode);
      pending.meta.textContent = "Notice • " + formatTime(new Date());
    } finally {
      isLoading = false;
      updateSendState();
      scrollToBottom();
      inputEl.focus();
    }
  }

  function resetChat() {
    if (isLoading) {
      return;
    }
    sessionId = createSessionId();
    messageList.innerHTML = "";
    if (welcomeCard) {
      welcomeCard.hidden = false;
    }
    inputEl.value = "";
    resizeTextarea();
    updateSendState();
    scrollToBottom();
    inputEl.focus();
  }

  function applyTheme(theme) {
    const resolved = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolved);
    themeToggleBtn.setAttribute(
      "aria-label",
      resolved === "dark" ? "Switch to light mode" : "Switch to dark mode"
    );
    themeToggleBtn.setAttribute(
      "title",
      resolved === "dark" ? "Switch to light mode" : "Switch to dark mode"
    );
  }

  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_STORAGE_KEY);
    } catch (_) {
      saved = null;
    }
    if (saved === "light" || saved === "dark") {
      applyTheme(saved);
      return;
    }
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(prefersDark ? "dark" : "light");
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch (_) {
      // Ignore storage errors in restricted environments
    }
  }

  // Event listeners
  composerForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage();
  });

  inputEl.addEventListener("input", () => {
    resizeTextarea();
    updateSendState();
  });

  inputEl.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  });

  starterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const question = button.getAttribute("data-question");
      if (question) {
        sendMessage(question);
      }
    });
  });

  newChatBtn.addEventListener("click", resetChat);
  themeToggleBtn.addEventListener("click", toggleTheme);

  // Initialize
  initTheme();
  resizeTextarea();
  updateSendState();
  inputEl.focus();
})();
