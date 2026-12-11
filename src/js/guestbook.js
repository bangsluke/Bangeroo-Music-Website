function stripHtml(input) {
  // Remove tags, then any leftover angle brackets, so no partial tag (e.g. "<scr<script>ipt>") survives.
  return input.replace(/<[^>]*>/g, "").replace(/[<>]/g, "");
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function renderMessage(container, message, prepend = false) {
  const item = document.createElement("p");
  item.className = "guestbook-msg";
  item.textContent = message;
  item.style.transform = `rotate(${randomInt(-3, 3)}deg)`;
  item.style.fontSize = `${0.9 + Math.random() * 0.2}em`;
  if (prepend && container.firstChild) {
    container.insertBefore(item, container.firstChild);
    return;
  }
  container.append(item);
}

export async function initGuestbook(siteConfig) {
  const wall = document.querySelector("#guestbook-wall");
  const form = document.querySelector("#guestbook-form");
  const input = document.querySelector("#guestbook-input");
  const counter = document.querySelector("#guestbook-count");
  const maxLength = siteConfig?.guestbook?.maxLength || 100;
  if (!wall || !form || !input || !counter) {
    return;
  }
  const status = document.createElement("small");
  status.id = "guestbook-status";
  status.style.color = "var(--color-text-secondary)";
  status.textContent = "";
  form.append(status);

  const setStatus = (message) => {
    status.textContent = message || "";
  };

  const refreshMessages = async () => {
    try {
      const response = await fetch(siteConfig.guestbook.readEndpoint);
      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        setStatus(errorBody.error || "Shout Wall is temporarily unavailable.");
        return;
      }
      const data = await response.json();
      wall.innerHTML = "";
      (data.messages || []).forEach((entry) => {
        renderMessage(wall, entry.message);
      });
      setStatus("");
    } catch {
      setStatus("Cannot connect to Shout Wall service.");
    }
  };

  const updateCounter = () => {
    counter.textContent = `${input.value.length}/${maxLength}`;
  };

  input.setAttribute("maxlength", String(maxLength));
  input.addEventListener("input", updateCounter);
  updateCounter();
  refreshMessages();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const value = stripHtml(input.value.trim()).slice(0, maxLength);
    if (!value) {
      setStatus("Message cannot be empty.");
      return;
    }

    try {
      const response = await fetch(siteConfig.guestbook.writeEndpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({ message: value })
      });
      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        setStatus(errorBody.error || "Unable to post message right now.");
        return;
      }
      renderMessage(wall, value, true);
      input.value = "";
      updateCounter();
      setStatus("Posted.");
    } catch {
      setStatus("Network error while posting.");
    }
  });
}
