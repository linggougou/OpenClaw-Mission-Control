(function () {
  const pages = {
    "command-deck": {
      title: "Command Deck",
      description: "System health, live pressure, release queue, and quick navigation into the highest-risk operator tasks.",
      src: "pages/command-deck.html"
    },
    "agents": {
      title: "Agents",
      description: "Searchable roster with status chips, desired-versus-observed summaries, and one-click paths into edit and chat.",
      src: "pages/agents.html"
    },
    "agent-detail": {
      title: "Agent Detail",
      description: "A deep control surface for one agent, including draft editing, revisions, runtime state, and release actions.",
      src: "pages/agent-detail.html"
    },
    "chat": {
      title: "Chat and Sessions",
      description: "Operator-grade chat parity with session switching, streaming output, and tool execution visibility.",
      src: "pages/chat.html"
    },
    "audit": {
      title: "Audit",
      description: "A durable operational timeline for revisions, apply runs, restarts, failures, and recovery actions.",
      src: "pages/audit.html"
    },
    "settings": {
      title: "Settings",
      description: "Connectivity, restart strategy, data-source wiring, and safety posture in one environment control room.",
      src: "pages/settings.html"
    }
  };

  const frame = document.querySelector("[data-prototype-frame]");
  const title = document.querySelector("[data-shell-title]");
  const description = document.querySelector("[data-shell-description]");
  const buttons = Array.from(document.querySelectorAll("[data-page]"));

  function activate(pageKey) {
    const page = pages[pageKey] || pages["command-deck"];
    if (!frame || !title || !description) {
      return;
    }

    title.textContent = page.title;
    description.textContent = page.description;
    frame.setAttribute("src", page.src);
    document.title = page.title + " | OpenClaw Mission Control Prototype";

    buttons.forEach((button) => {
      button.classList.toggle("active", button.getAttribute("data-page") === pageKey);
    });
  }

  function syncFromHash() {
    const pageKey = window.location.hash.replace("#", "") || "command-deck";
    activate(pageKey);
  }

  buttons.forEach((button) => {
    button.addEventListener("click", function () {
      const pageKey = button.getAttribute("data-page") || "command-deck";
      window.location.hash = pageKey;
    });
  });

  window.addEventListener("hashchange", syncFromHash);
  syncFromHash();
})();
