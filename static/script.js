
const chatForm = document.getElementById("chatForm");
const userInput = document.getElementById("userInput");
const chatMessages = document.getElementById("chatMessages");
const sendBtn = document.getElementById("sendBtn");
const newChatBtn = document.getElementById("newChatBtn");

const pdfInput = document.getElementById("pdfInput");
const pdfUploadBtn = document.getElementById("pdfUploadBtn");



let selectedPDF = null;

const pdfFileName = document.getElementById("pdfFileName");
const pdfNameText = document.getElementById("pdfNameText");
const removePDF = document.getElementById("removePDF");




let sessionExpired = false;
let remainingSeconds = 600;
let timerInterval = null;
let sessionReady = false;

pdfUploadBtn.addEventListener("click", function () {
    pdfInput.click();
});

pdfInput.addEventListener("change", function () {

    const file = pdfInput.files[0];

    if (!file) return;

    if (file.type !== "application/pdf") {
        alert("Please select a PDF file.");
        pdfInput.value = "";
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        alert("PDF size must be less than 5 MB.");
        pdfInput.value = "";
        return;
    }

    selectedPDF = file;

    pdfNameText.textContent = file.name;
    pdfFileName.style.display = "block";

});

removePDF.addEventListener("click", function () {
    selectedPDF = null;
    pdfInput.value = "";
    pdfFileName.style.display = "none";
});


// 1. SESSION TIMER CONFIGURATION





// Timer display
const timerBox = document.createElement("div");
timerBox.id = "sessionTimer";

timerBox.innerHTML = `
    <i class="fa-regular fa-clock"></i>
    <span id="timerText"
          style="display:inline-block; min-width:45px; color:white;">
        10:00
    </span>
`;

timerBox.style.cssText = `
    position:fixed;
    top:15px;
    right:20px;
    z-index:9998;
    background:#1e293b;
    color:white;
    padding:10px 16px;
    border-radius:10px;
    font-weight:600;
    font-size:14px;
    display:flex;
    gap:8px;
    align-items:center;
    box-shadow:0 4px 15px rgba(0,0,0,0.2);
`;

document.body.appendChild(timerBox);


// Expiry popup
const expiryOverlay = document.createElement("div");

expiryOverlay.id = "expiryOverlay";

expiryOverlay.style.cssText = `
    position:fixed;
    inset:0;
    background:rgba(0,0,0,0.85);
    z-index:10000;
    display:none;
    align-items:center;
    justify-content:center;
    padding:20px;
`;

expiryOverlay.innerHTML = `
    <div style="
        background:#1e293b;
        color:white;
        padding:35px;
        border-radius:16px;
        text-align:center;
        max-width:400px;
        width:100%;
        box-shadow:0 15px 50px rgba(0,0,0,0.4);
    ">

        <i class="fa-solid fa-clock"
           style="font-size:45px;color:#f87171;">
        </i>

        <h2 style="margin:20px 0 10px;">
            Session Expired!
        </h2>

        <p style="color:#cbd5e1;line-height:1.6;">
            Your 10-minute free demo session has expired.
            Thank you for trying our AI chatbot.
        </p>

        <p style="
            color:#94a3b8;
            font-size:13px;
            margin-top:20px;
        ">
            Please contact us for further access.
        </p>

    </div>
`;

document.body.appendChild(expiryOverlay);



// 2. SESSION LOCK FUNCTION

function lockChatbot() {

    if (sessionExpired) return;

    sessionExpired = true;

    clearInterval(timerInterval);

    timerBox.innerHTML = `
        <i class="fa-solid fa-clock"></i>
        <span>00:00</span>
    `;

    userInput.disabled = true;
    sendBtn.disabled = true;
    newChatBtn.disabled = true;
    uploadBtn.disabled = true;
    imageInput.disabled = true;

    userInput.placeholder = "Your demo session has expired.";

    expiryOverlay.style.display = "flex";
}


// 3. TIMER UPDATE

function updateTimer() {

    if (sessionExpired) return;

    if (remainingSeconds <= 0) {
        lockChatbot();
        return;
    }

    const minutes = Math.floor(remainingSeconds / 60);
    const seconds = remainingSeconds % 60;

    const formattedTime =
        String(minutes).padStart(2, "0") +
        ":" +
        String(seconds).padStart(2, "0");

document.getElementById("timerText").textContent = formattedTime;
    if (remainingSeconds <= 60) {
        timerBox.style.background = "#991b1b";
    }

    remainingSeconds--;
}


// 4. CONNECT TIMER WITH FLASK BACKEND

async function startSessionTimer() {

    try {

        const response = await fetch("/session-status");

        const data = await response.json();

        if (!response.ok || data.expired) {
            lockChatbot();
            return;
        }

        remainingSeconds = data.remaining;

        sessionReady = true;

        updateTimer();

        timerInterval = setInterval(updateTimer, 1000);

        userInput.disabled = false;
        sendBtn.disabled = false;

    }

    catch (error) {

        console.error("Session verification failed:", error);
document.getElementById("timerText").textContent = "--:--";

        userInput.disabled = true;
        sendBtn.disabled = true;

    }
}


// 5. IMAGE UPLOAD

const imageInput = document.createElement("input");

imageInput.type = "file";
imageInput.accept = "image/*";
imageInput.hidden = true;

const uploadBtn = document.createElement("button");

uploadBtn.type = "button";
uploadBtn.title = "Image upload karo";
uploadBtn.setAttribute("aria-label", "Image upload karo");
uploadBtn.innerHTML = '<i class="fa-solid fa-image"></i>';
uploadBtn.id = "uploadBtn";

const imageLabel = document.createElement("button");

imageLabel.type = "button";
imageLabel.hidden = true;
imageLabel.id = "imageLabel";

sendBtn.parentNode.insertBefore(uploadBtn, sendBtn);
sendBtn.parentNode.insertBefore(imageLabel, sendBtn);

chatForm.appendChild(imageInput);


function clearImage() {

    imageInput.value = "";
    imageLabel.hidden = true;

}


uploadBtn.addEventListener("click", () => {

    if (sessionExpired || !sessionReady) return;

    imageInput.click();

});


imageLabel.addEventListener("click", clearImage);


imageInput.addEventListener("change", () => {

    const file = imageInput.files[0];

    if (!file) return clearImage();

    imageLabel.textContent = file.name.slice(0, 18) + " ✕";

    imageLabel.hidden = false;

});


// Compress uploaded image
async function getImage(file) {

    const bmp = await createImageBitmap(file);

    const scale = Math.min(
        1,
        1024 / Math.max(bmp.width, bmp.height)
    );

    const canvas = document.createElement("canvas");

    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);

    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#fff";

    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.drawImage(
        bmp,
        0,
        0,
        canvas.width,
        canvas.height
    );

    return canvas.toDataURL("image/jpeg", 0.8);

}


// 6. ADD MESSAGE TO CHAT


function addMessage(message, sender, image) {

    const welcomeScreen = document.getElementById("welcomeScreen");

    if (welcomeScreen) {
        welcomeScreen.remove();
    }

    const messageDiv = document.createElement("div");

    messageDiv.className = `message ${sender}-message`;

    const icon = document.createElement("div");

    icon.className = "message-icon";

    icon.innerHTML = sender === "user"
        ? '<i class="fa-solid fa-user"></i>'
        : '<i class="fa-solid fa-robot"></i>';

    const content = document.createElement("div");

    content.className = "message-content";

    // Safe Markdown rendering
    content.innerHTML = DOMPurify.sanitize(marked.parse(message));

    // Code highlighting
    content.querySelectorAll("pre code").forEach((block) => {

        hljs.highlightElement(block);

        const wrapper = document.createElement("div");

        wrapper.className = "code-wrapper";

        const header = document.createElement("div");

        header.className = "code-header";

        const language = [...block.classList]
            .find(cls => cls.startsWith("language-"));

        const languageName = language
            ? language.replace("language-", "").toUpperCase()
            : "CODE";

        header.innerHTML = `<span>${languageName}</span>`;

        const copyBtn = document.createElement("button");

        copyBtn.className = "copy-code";

        copyBtn.textContent = "Copy Code";

        copyBtn.addEventListener("click", async () => {

            await navigator.clipboard.writeText(block.textContent);

            copyBtn.textContent = "Copied!";

            setTimeout(() => {
                copyBtn.textContent = "Copy Code";
            }, 1500);

        });

        header.appendChild(copyBtn);

        const pre = block.parentElement;

        pre.parentNode.insertBefore(wrapper, pre);

        wrapper.appendChild(header);

        wrapper.appendChild(pre);

    });



    // Display uploaded image
    if (image) {

        const img = document.createElement("img");

        img.src = image;

        img.alt = "Uploaded image";

        img.style.cssText = `
            display:block;
            max-width:100%;
            max-height:240px;
            border-radius:8px;
        `;

        content.prepend(img);

    }


    messageDiv.appendChild(icon);

    messageDiv.appendChild(content);

    chatMessages.appendChild(messageDiv);

    chatMessages.scrollTop = chatMessages.scrollHeight;

    return messageDiv;

}


// 7. LOADING INDICATOR

function showLoading() {

    const loadingDiv = document.createElement("div");

    loadingDiv.className = "message bot-message loading-message";

    loadingDiv.innerHTML = `
        <div class="message-icon">
            <i class="fa-solid fa-robot"></i>
        </div>

        <div class="message-content">
            <p>
                <i class="fa-solid fa-spinner fa-spin"></i>
                AI is thinking...
            </p>
        </div>
    `;

    chatMessages.appendChild(loadingDiv);

    chatMessages.scrollTop = chatMessages.scrollHeight;

    return loadingDiv;

}



// LINE BY LINE TYPING EFFECT
async function addBotMessageWithTyping(message) {

    const loadingDiv = addMessage("", "bot");
    const content = loadingDiv.querySelector(".message-content");

    const lines = message.split("\n");
    let displayedText = "";

    for (let i = 0; i < lines.length; i++) {

        displayedText += lines[i] + (i < lines.length - 1 ? "\n" : "");

        content.textContent = displayedText;

        chatMessages.scrollTop = chatMessages.scrollHeight;

        // Speed: 100 milliseconds per line
        await new Promise(resolve => setTimeout(resolve, 100));
    }

    // Apply proper Markdown formatting after typing
    content.innerHTML = DOMPurify.sanitize(marked.parse(message));

    // Apply code highlighting
    content.querySelectorAll("pre code").forEach(block => {
        hljs.highlightElement(block);
    });

    chatMessages.scrollTop = chatMessages.scrollHeight;
}




// 8. SEND MESSAGE TO FLASK BACKEND

async function sendMessage(message, image, pdf) {
    if (sessionExpired || !sessionReady) return;

    const loadingMessage = showLoading();

    try {

        const response = await fetch("/chat", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

           body: JSON.stringify({
                message: message,
                image: image,
                pdf: pdf,
                calculate:true
           })

        });

        const data = await response.json();

        loadingMessage.remove();

        // Session expired on backend
        if (response.status === 403 && data.expired) {

            lockChatbot();

            return;

        }

        if (!response.ok) {

            throw new Error(
                data.error || "Something went wrong"
            );

        }

        if (!sessionExpired) {

                 await addBotMessageWithTyping(data.reply);
        }

    }

    catch (error) {

        loadingMessage.remove();

        if (!sessionExpired) {

            addMessage("Error: " + error.message, "bot");

        }

    }

    finally {

        if (!sessionExpired) {

            sendBtn.disabled = false;

            userInput.focus();

        }

    }

}


// 9. FORM SUBMIT

// 9. FORM SUBMIT

chatForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    if (sessionExpired || !sessionReady || sendBtn.disabled) return;

    let message = userInput.value.trim();

    const file = imageInput.files[0];
    const pdfFile = selectedPDF;

    if (message === "" && !file && !pdfFile) return;

    sendBtn.disabled = true;

    let image = null;
    let pdf = null;

    // Image processing
    if (file) {

        try {
            image = await getImage(file);
        }
        catch (error) {
            sendBtn.disabled = false;
            clearImage();

            addMessage(
                "Error: Ye image nahi khuli. JPG ya PNG try karo.",
                "bot"
            );
            return;
        }
    }

    // PDF processing
    if (pdfFile) {

        try {

            pdf = await new Promise((resolve, reject) => {

                const reader = new FileReader();

                reader.onload = () => resolve(reader.result);
                reader.onerror = () => reject(reader.error);

                reader.readAsDataURL(pdfFile);

            });

        }
        catch (error) {

            sendBtn.disabled = false;

            addMessage("Error: PDF could not be read.", "bot");

            return;
        }
    }

    if (sessionExpired) return;

    if (!message) {
        message = pdfFile
            ? "Please summarize this PDF."
            : "Is image mein kya hai?";
    }

    const displayMessage = pdfFile
        ? message + "\n\n📄 Uploaded: " + pdfFile.name
        : message;

    addMessage(displayMessage, "user", image);

    userInput.value = "";
    userInput.style.height = "auto";

    clearImage();

    selectedPDF = null;
    pdfInput.value = "";
    pdfFileName.style.display = "none";

    sendMessage(message, image, pdf);

});


// 10. ENTER TO SEND

userInput.addEventListener("keydown", function(event) {

    if (event.key === "Enter" && !event.shiftKey) {

        event.preventDefault();

        if (!sessionExpired && sessionReady) {
            chatForm.requestSubmit();
        }

    }

});


// 11. AUTO RESIZE TEXTAREA

userInput.addEventListener("input", function() {

    this.style.height = "auto";

    this.style.height = Math.min(
        this.scrollHeight,
        150
    ) + "px";

});


// 12. NEW CHAT

newChatBtn.addEventListener("click", function() {

    if (sessionExpired || !sessionReady) return;

    chatMessages.innerHTML = `
        <div class="welcome-screen" id="welcomeScreen">

            <div class="welcome-icon">
                <i class="fa-solid fa-robot"></i>
            </div>

            <h1>How can I help you today?</h1>

            <p>Ask me anything. Let's explore together.</p>

        </div>
    `;

    userInput.value = "";

    userInput.style.height = "auto";

    clearImage();

    userInput.focus();

});


// 13. START SESSION TIMER


startSessionTimer();
