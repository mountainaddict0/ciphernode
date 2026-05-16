import { decodeUtf8, decryptFileInMemory, encodeUtf8, encryptFileForUpload, randomUid } from "./crypto.js";

const conversationList = document.getElementById("conversationList");
const messageStream = document.getElementById("messageStream");
const messageTemplate = document.getElementById("messageTemplate");
const activeConversationTitle = document.getElementById("activeConversationTitle");
const activeConversationMeta = document.getElementById("activeConversationMeta");
const ephemeralToggle = document.getElementById("ephemeralToggle");
const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const attachFileButton = document.getElementById("attachFileButton");
const fileInput = document.getElementById("fileInput");
const searchInput = document.getElementById("conversationSearch");
const copyUidButton = document.getElementById("copyUidButton");
const rotateUidButton = document.getElementById("rotateUidButton");
const connectButton = document.getElementById("connectButton");
const peerUidInput = document.getElementById("peerUidInput");
const emptyState = document.getElementById("emptyState");

let localUid = randomUid();
document.getElementById("localUid").textContent = `UID: ${localUid}`;

const state = {
  conversations: [],
  messages: new Map(),
  activeConversationId: null,
  socket: null,
  pendingFile: null,
  conversationCounter: 0
};

function formatTime(timestamp) {
  return new Date(timestamp * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function getWebSocketEndpoint() {
  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  const hostname = window.location.hostname || "127.0.0.1";
  const port = window.location.port || "8787";
  return `${protocol}://${hostname}:${port}/ciphernode`;
}

function blobToBase64(blob) {
  return blob.arrayBuffer().then((buffer) => {
    let binary = "";
    const bytes = new Uint8Array(buffer);
    for (let index = 0; index < bytes.length; index += 1) {
      binary += String.fromCharCode(bytes[index]);
    }
    return window.btoa(binary);
  });
}

function base64ToBlob(base64, mimeType = "application/octet-stream") {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mimeType });
}

function renderConversations(filterText = "") {
  conversationList.innerHTML = "";
  const normalized = filterText.trim().toLowerCase();
  const items = state.conversations.filter((conversation) => {
    if (!normalized) {
      return true;
    }
    return conversation.title.toLowerCase().includes(normalized) || conversation.peerUid.includes(normalized);
  });

  for (const conversation of items) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `conversation-item${conversation.id === state.activeConversationId ? " active" : ""}`;
    const titleRow = document.createElement("div");
    titleRow.className = "message-meta";

    const title = document.createElement("strong");
    title.textContent = conversation.title;

    const status = document.createElement("span");
    status.className = "message-time";
    status.textContent = conversation.status;

    titleRow.append(title, status);

    const peerLine = document.createElement("p");
    peerLine.className = "subtle";
    peerLine.textContent = conversation.peerUid;

    const messageLine = document.createElement("p");
    messageLine.className = "subtle";
    messageLine.textContent = conversation.lastMessage;

    button.append(titleRow, peerLine, messageLine);
    button.addEventListener("click", () => {
      state.activeConversationId = conversation.id;
      ephemeralToggle.checked = Boolean(conversation.ephemeralToggle);
      activeConversationTitle.textContent = conversation.title;
      activeConversationMeta.textContent = `Peer UID ${conversation.peerUid} · TTL ${conversation.ttlSetting || "off"}`;
      renderConversations(searchInput.value);
      renderMessages();
    });
    conversationList.appendChild(button);
  }

  if (!items.length) {
    const hint = document.createElement("p");
    hint.className = "subtle";
    hint.textContent = normalized ? "No conversations match this search." : "No conversations yet. Start one by entering a recipient UID.";
    conversationList.appendChild(hint);
  }
}

function renderMessageCard(message) {
  const fragment = messageTemplate.content.cloneNode(true);
  const card = fragment.querySelector(".message-card");
  const sender = fragment.querySelector(".message-sender");
  const time = fragment.querySelector(".message-time");
  const body = fragment.querySelector(".message-body");

  card.dataset.messageId = message.id;
  card.classList.add(message.senderId === localUid ? "outgoing" : "incoming");
  sender.textContent = message.senderId === localUid ? "You" : message.senderId;
  time.textContent = formatTime(message.timestamp);

  if (message.expired) {
    card.classList.add("expired");
    body.innerHTML = `<div class="message-placeholder"><span class="expired-banner">Expired</span><span>Message removed locally after TTL elapsed.</span></div>`;
    return fragment;
  }

  if (message.messageType === "file") {
    const fileCard = document.createElement("div");
    fileCard.className = "file-card";

    const fileName = document.createElement("span");
    fileName.className = "file-name";
    fileName.textContent = message.fileName;

    const fileHint = document.createElement("span");
    fileHint.className = "subtle";
    fileHint.textContent = "Encrypted file blob ready for peer key exchange";

    fileCard.append(fileName, fileHint);
    body.replaceChildren(fileCard);
    return fragment;
  }

  body.textContent = decodeUtf8(message.payloadBytes || encodeUtf8(message.text || ""));
  return fragment;
}

function renderMessages() {
  messageStream.innerHTML = "";
  if (!state.activeConversationId) {
    messageStream.appendChild(emptyState);
    return;
  }

  const messages = state.messages.get(state.activeConversationId) || [];
  for (const message of messages) {
    messageStream.appendChild(renderMessageCard(message));
  }
  messageStream.scrollTop = messageStream.scrollHeight;
}

function enqueueMessage(message) {
  if (!state.messages.has(message.conversationId)) {
    state.messages.set(message.conversationId, []);
  }
  state.messages.get(message.conversationId).push(message);
  renderMessages();
}

function updateConversationPreview(conversationId, lastMessage) {
  const conversation = state.conversations.find((item) => item.id === conversationId);
  if (conversation) {
    conversation.lastMessage = lastMessage;
  }
  renderConversations(searchInput.value);
}

function focusConversation(conversation) {
  if (!conversation) {
    return;
  }

  state.activeConversationId = conversation.id;
  activeConversationTitle.textContent = conversation.title;
  activeConversationMeta.textContent = `Peer UID ${conversation.peerUid} · TTL ${conversation.ttlSetting || "off"}`;
  ephemeralToggle.checked = Boolean(conversation.ephemeralToggle);
  renderConversations(searchInput.value);
  renderMessages();
}

function getOrCreateConversationByUid(peerUid) {
  const normalizedUid = normalizeUidInput(peerUid);
  if (!isValidUid(normalizedUid)) {
    return null;
  }

  const existing = state.conversations.find((conversation) => conversation.peerUid === normalizedUid);
  if (existing) {
    return existing;
  }

  state.conversationCounter += 1;
  const conversation = {
    id: `conv-${state.conversationCounter}`,
    title: `Chat ${normalizedUid}`,
    peerUid: normalizedUid,
    lastMessage: "No messages yet",
    status: "active",
    ephemeralToggle: false,
    ttlSetting: 0
  };
  state.conversations.unshift(conversation);
  return conversation;
}

function getCurrentConversation() {
  return state.conversations.find((conversation) => conversation.id === state.activeConversationId) || null;
}

function normalizeUidInput(value) {
  return value.replace(/[^0-9]/g, "").slice(0, 12).replace(/(.{4})/g, "$1-").replace(/-$/, "");
}

function isValidUid(value) {
  return /^\d{4}-\d{4}-\d{4}$/.test(value);
}

function createConversationFromUid(peerUid) {
  return getOrCreateConversationByUid(peerUid);
}

function deriveExpiryTimestamp(ttlSeconds, readStatus) {
  if (!readStatus || ttlSeconds <= 0) {
    return null;
  }
  return Math.floor(Date.now() / 1000) + ttlSeconds;
}

function refreshConnectButtonState() {
  connectButton.disabled = !isValidUid(normalizeUidInput(peerUidInput.value));
}

function purgeExpiredMessages() {
  const currentEpochSeconds = Math.floor(Date.now() / 1000);
  const messages = state.messages.get(state.activeConversationId) || [];
  const nextMessages = messages.filter((message) => {
    if (!message.readStatus || !message.expiryTimestamp) {
      return true;
    }
    return message.expiryTimestamp > currentEpochSeconds;
  });

  state.messages.set(state.activeConversationId, nextMessages);
  renderMessages();
}

function establishWebSocket() {
  if (state.socket) {
    try {
      state.socket.close();
    } catch {
      // Ignore close failures when rotating UIDs or reconnecting.
    }
  }

  const endpoint = getWebSocketEndpoint();
  const socket = new WebSocket(endpoint);
  state.socket = socket;

  socket.onopen = () => {
    console.info("CipherNode socket open");
    socket.send(JSON.stringify({ type: "hello", uid: localUid }));
  };

  socket.onmessage = async (event) => {
    let packet;
    try {
      packet = JSON.parse(event.data);
    } catch {
      console.warn("Ignoring non-JSON packet");
      return;
    }

    if (packet.type === "text") {
      const conversation = getOrCreateConversationByUid(packet.senderId || packet.fromUid || packet.conversationPeerUid || packet.peerUid || "");
      if (conversation) {
        enqueueMessage({
          id: packet.id,
          conversationId: conversation.id,
          senderId: packet.fromUid || packet.senderId,
          payloadBytes: encodeUtf8(packet.text || ""),
          timestamp: packet.timestamp,
          readStatus: 1,
          expiryTimestamp: packet.expiryTimestamp,
          messageType: "text",
          text: packet.text || ""
        });
        updateConversationPreview(conversation.id, packet.text || "New message");
        if (!state.activeConversationId || state.activeConversationId === conversation.id || state.messages.size === 1) {
          focusConversation(conversation);
        }
      }
      return;
    }

    if (packet.type === "file") {
      const conversation = getOrCreateConversationByUid(packet.senderId || packet.fromUid || packet.peerUid || "");
      const encryptedBlob = packet.fileBlobBase64 ? base64ToBlob(packet.fileBlobBase64) : null;
      const decryptedBytes = packet.decryptionKey && encryptedBlob
        ? await decryptFileInMemory(encryptedBlob, packet.decryptionKey)
        : null;

      if (conversation) {
        enqueueMessage({
          id: packet.id,
          conversationId: conversation.id,
          senderId: packet.fromUid || packet.senderId,
          text: decryptedBytes ? `Received encrypted file (${decryptedBytes.byteLength} bytes)` : `Encrypted file received (${packet.fileName || "attachment"})`,
          timestamp: packet.timestamp,
          readStatus: 1,
          expiryTimestamp: packet.expiryTimestamp,
          messageType: "file",
          fileName: packet.fileName || "attachment"
        });
        updateConversationPreview(conversation.id, `File received: ${packet.fileName || "attachment"}`);
        if (!state.activeConversationId || state.activeConversationId === conversation.id || state.messages.size === 1) {
          focusConversation(conversation);
        }
      }
      return;
    }

    if (packet.type === "expired") {
      purgeExpiredMessages();
    }
  };

  socket.onclose = () => {
    if (!state.activeConversationId) {
      return;
    }
    activeConversationMeta.textContent = "Connection closed. Reconnecting in 3 seconds...";
    setTimeout(establishWebSocket, 3000);
  };
}

async function sendCurrentMessage() {
  let conversation = getCurrentConversation();
  if (!conversation) {
    const autoCreated = createConversationFromUid(peerUidInput.value);
    if (!autoCreated) {
      activeConversationMeta.textContent = "Enter a recipient UID above before sending.";
      return;
    }
    updateActiveConversationView(autoCreated);
    conversation = autoCreated;
  }

  if (!conversation) {
    return;
  }

  const text = messageInput.value.trim();
  const ttlSeconds = conversation.ephemeralToggle ? conversation.ttlSetting : 0;
  const timestamp = Math.floor(Date.now() / 1000);
  const canSendSocket = Boolean(state.socket && state.socket.readyState === WebSocket.OPEN);
  const recipientUid = conversation.peerUid;

  if (state.pendingFile) {
    const fileResult = await encryptFileForUpload(state.pendingFile);
    const encryptedBlob = fileResult.encryptedBlob;
    const fileBlobBase64 = await blobToBase64(encryptedBlob);
    if (canSendSocket) {
      state.socket.send(JSON.stringify({
        type: "file",
        conversationId: conversation.id,
        senderId: localUid,
        recipientUid,
        timestamp,
        expiryTimestamp: deriveExpiryTimestamp(ttlSeconds, true),
        fileName: fileResult.originalName,
        blobSize: encryptedBlob.size,
        fileBlobBase64
      }));
    }

    enqueueMessage({
      id: crypto.randomUUID(),
      conversationId: conversation.id,
      senderId: localUid,
      timestamp,
      readStatus: 1,
      expiryTimestamp: deriveExpiryTimestamp(ttlSeconds, true),
      messageType: "file",
      fileName: fileResult.originalName
    });
    updateConversationPreview(conversation.id, `File attached: ${fileResult.originalName}`);

    state.pendingFile = null;
    fileInput.value = "";
  }

  if (!text) {
    return;
  }

  const payload = encodeUtf8(text);
  if (canSendSocket) {
    state.socket.send(JSON.stringify({
      type: "text",
      conversationId: conversation.id,
      senderId: localUid,
      recipientUid,
      timestamp,
      expiryTimestamp: deriveExpiryTimestamp(ttlSeconds, true),
      text
    }));
  }

  enqueueMessage({
    id: crypto.randomUUID(),
    conversationId: conversation.id,
    senderId: localUid,
    payloadBytes: payload,
    timestamp,
    readStatus: 1,
    expiryTimestamp: deriveExpiryTimestamp(ttlSeconds, true),
    messageType: "text",
    text
  });
  updateConversationPreview(conversation.id, text);

  messageInput.value = "";
}

function updateActiveConversationView(conversation) {
  if (!conversation) {
    state.activeConversationId = null;
    activeConversationTitle.textContent = "No active conversation";
    activeConversationMeta.textContent = "Enter a recipient UID to begin a secure chat";
    ephemeralToggle.checked = false;
    renderConversations(searchInput.value);
    renderMessages();
    return;
  }

  state.activeConversationId = conversation.id;
  activeConversationTitle.textContent = conversation.title;
  activeConversationMeta.textContent = `Peer UID ${conversation.peerUid} · TTL ${conversation.ttlSetting || "off"}`;
  ephemeralToggle.checked = Boolean(conversation.ephemeralToggle);
  renderConversations(searchInput.value);
  renderMessages();
}

async function rotateLocalUid() {
  localUid = randomUid();
  document.getElementById("localUid").textContent = `UID: ${localUid}`;
  establishWebSocket();
}

async function copyLocalUid() {
  await navigator.clipboard.writeText(localUid);
  copyUidButton.textContent = "Copied";
  setTimeout(() => {
    copyUidButton.textContent = "Copy";
  }, 1200);
}

searchInput.addEventListener("input", () => renderConversations(searchInput.value));
ephemeralToggle.addEventListener("change", () => {
  const conversation = getCurrentConversation();
  if (conversation) {
    conversation.ephemeralToggle = ephemeralToggle.checked;
  }
});
sendButton.addEventListener("click", () => {
  void sendCurrentMessage();
});
messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    void sendCurrentMessage();
  }
});
fileInput.addEventListener("change", () => {
  state.pendingFile = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
});
attachFileButton.addEventListener("click", () => {
  fileInput.click();
});
copyUidButton.addEventListener("click", () => {
  void copyLocalUid();
});
rotateUidButton.addEventListener("click", () => {
  void rotateLocalUid();
});
connectButton.addEventListener("click", () => {
  const conversation = createConversationFromUid(peerUidInput.value);
  if (!conversation) {
    activeConversationMeta.textContent = "Enter a valid recipient UID like 1234-5678-9012";
    return;
  }

  updateActiveConversationView(conversation);
  peerUidInput.value = "";
  refreshConnectButtonState();
});
peerUidInput.addEventListener("input", () => {
  peerUidInput.value = normalizeUidInput(peerUidInput.value);
  refreshConnectButtonState();
});

messageInput.addEventListener("input", () => {
  const lineCount = messageInput.value.split("\n").length;
  messageInput.style.height = "auto";
  messageInput.style.height = `${Math.min(160, Math.max(56, lineCount * 24 + 20))}px`;
});

renderConversations();
renderMessages();
establishWebSocket();
setInterval(purgeExpiredMessages, 1000);
refreshConnectButtonState();