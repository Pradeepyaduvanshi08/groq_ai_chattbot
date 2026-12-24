
import os
import time
import uuid
import base64
import ast
import operator
import math
import re

from io import BytesIO
from datetime import timedelta

from pypdf import PdfReader
from flask import Flask, render_template, request, jsonify, session
from dotenv import load_dotenv
from groq import Groq



# 1. CONFIGURATION


load_dotenv()

app = Flask(__name__)

def debug_log(*args, **kwargs):
    if os.getenv("FLASK_DEBUG") == "1":
        print(*args, **kwargs)

app.secret_key = os.getenv("FLASK_SECRET_KEY")

if not app.secret_key:
    raise RuntimeError("FLASK_SECRET_KEY is missing in .env file")

app.config["PERMANENT_SESSION_LIFETIME"] = timedelta(days=30)
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_SECURE"] = (
    os.getenv("COOKIE_SECURE", "0") == "1"
)

# 10-minute demo session
SESSION_DURATION = 600

# Groq API
api_key = os.getenv("GROQ_API_KEY")
client = Groq(api_key=api_key) if api_key else None

conversation_store = {}
MAX_HISTORY_MESSAGES = 12
pdf_store = {}



# 2. CONVERSATION ID


def get_conversation_id():

    if "conversation_id" not in session:
        session["conversation_id"] = str(uuid.uuid4())

    return session["conversation_id"]



# 3. AI-BASED SMART SEARCH DETECTION



def detect_search_intent(user_message):

    try:

        response = client.chat.completions.create(
            model="openai/gpt-oss-120b",

            messages=[
                {
                    "role": "system",
                    "content": (
                        "Classify the user message. "
                        "Reply with exactly one word: "
                        "SEARCH or NO_SEARCH. "
                        "Use SEARCH for current, latest, "
                        "government schemes, jobs, vacancies, "
                        "news, prices and updated information. "
                        "Use NO_SEARCH for programming, "
                        "education, mathematics and general concepts."
                    )
                },
                {
                    "role": "user",
                    "content": user_message
                }
            ],

            temperature=0,
            max_completion_tokens=256,
            reasoning_effort="low",
            include_reasoning=False
        )

        message = response.choices[0].message
        decision = (message.content or "").strip().upper()
        if not decision:
            print("Classifier returned empty content.")
            return False


        print("Classifier Raw Response:", repr(message.content))
        print("Classifier Reasoning:", repr(message.reasoning))
        print("AI Search Decision:", decision)

        if "SEARCH" in decision and "NO_SEARCH" not in decision:
            return True

        return False

    except Exception as e:

        print("Search detection error:", repr(e))

        return False




# 4. PDF TEXT EXTRACTION


def extract_pdf_text(pdf_data):

    pdf_bytes = base64.b64decode(
        pdf_data.split(",")[1]
    )

    pdf_file = BytesIO(pdf_bytes)

    reader = PdfReader(pdf_file)

    extracted_text = ""

    for page in reader.pages:

        extracted_text += page.extract_text() or ""

    return extracted_text



# 5. SYSTEM PROMPT


SYSTEM_PROMPT = """
You are an expert AI assistant.

You can analyze text, images, PDFs and programming code.

For programming and code debugging:

1. Identify syntax, logical and runtime errors.
2. Explain why each error occurs.
3. Provide corrected, working code.
4. Suggest optimized code when useful.
5. Support Python, Java, C, C++, JavaScript, PHP and SQL.
6. Always use the programming language provided by the user.
7. If code is correct, clearly confirm it.
8. Explain solutions in simple, beginner-friendly language.
9. Format code using Markdown code blocks with language names.
10. Keep answers concise and focused on the user's question.

For general questions:

1. Give accurate and clear answers.
2. Avoid unnecessary explanations.
3. Ask for missing information when required.
4. Use web search results when available for current information.
5. Never pretend to have searched the internet if no search was performed.
6. Clearly communicate uncertainty when information is unavailable.
"""



# 6. SESSION TIMER


def get_session_remaining():

    start_time = session.get("session_started_at")

    if start_time is None:

        session["session_started_at"] = time.time()
        session.permanent = True

        start_time = session["session_started_at"]

    elapsed = time.time() - start_time

    remaining = SESSION_DURATION - elapsed

    return max(0, int(remaining))



# 7. CALCULATOR


def calculate_expression(expression):

    operators = {
        ast.Add: operator.add,
        ast.Sub: operator.sub,
        ast.Mult: operator.mul,
        ast.Div: operator.truediv,
        ast.Pow: operator.pow,
        ast.Mod: operator.mod,
        ast.FloorDiv: operator.floordiv
    }

    def evaluate(node):

        if (
            isinstance(node, ast.Constant)
            and isinstance(node.value, (int, float))
        ):
            return node.value

        if isinstance(node, ast.BinOp) and type(node.op) in operators:

            left = evaluate(node.left)
            right = evaluate(node.right)

            return operators[type(node.op)](left, right)

        if isinstance(node, ast.UnaryOp):

            value = evaluate(node.operand)

            if isinstance(node.op, ast.UAdd):
                return value

            if isinstance(node.op, ast.USub):
                return -value

        raise ValueError("Invalid mathematical expression")

    tree = ast.parse(expression, mode="eval")

    result = evaluate(tree.body)

    if isinstance(result, complex) or not math.isfinite(result):
        raise ValueError("Invalid calculation result")

    return result



# 8. HOME ROUTE


@app.route("/")
def home():

    if "session_started_at" not in session:

        session["session_started_at"] = time.time()
        session.permanent = True

        get_conversation_id()

    return render_template("index.html")



# 9. SESSION STATUS API


@app.route("/session-status", methods=["GET"])
def session_status():

    remaining = get_session_remaining()

    if remaining <= 0:

        return jsonify({
            "expired": True,
            "remaining": 0,
            "message": "Your 10-minute demo session has expired."
        }), 403

    return jsonify({
        "expired": False,
        "remaining": remaining
    })



# 10. CHAT ROUTE


@app.route("/chat", methods=["POST"])
def chat():

    remaining = get_session_remaining()

    if remaining <= 0:

        return jsonify({
            "expired": True,
            "error": "Your 10-minute demo session has expired."
        }), 403

    if not client:

        return jsonify({
            "error": "Groq API key is not configured."
        }), 500

    try:

        data = request.get_json() or {}

        user_message = data.get("message", "").strip()

        image = data.get("image")
        pdf = data.get("pdf")

        # ==================================
        # CALCULATOR PROCESSING
        # ==================================

        if (
            data.get("calculate")
            and re.fullmatch(
                r"[0-9+\-*/().%\s]+",
                user_message
            )
        ):

            try:

                result = calculate_expression(user_message)

                return jsonify({
                    "reply": f"Result: {result}",
                    "remaining": get_session_remaining()
                })

            except Exception:

                return jsonify({
                    "error": "Invalid mathematical expression."
                }), 400

        # ==================================
        # MESSAGE VALIDATION
        # ==================================

        if not user_message:

            return jsonify({
                "error": "Please enter a message."
            }), 400

        # ==================================
        # MODEL CONFIGURATION
        # ==================================

        model = "openai/gpt-oss-120b"

        content = user_message

        extra = {}

        # ==================================
        # IMAGE PROCESSING
        # ==================================

        if image:

            model = "qwen/qwen3.8-27b"

            content = [
                {
                    "type": "text",
                    "text": user_message
                },
                {
                    "type": "image_url",
                    "image_url": {
                        "url": image
                    }
                }
            ]

            extra = {
                "reasoning_format": "hidden"
            }

        # ==================================
        # PDF PROCESSING
        # ==================================

        if pdf:

            pdf_text = extract_pdf_text(pdf)

            if not pdf_text.strip():

                return jsonify({
                    "error": "No readable text found in this PDF."
                }), 400

            pdf_store[get_conversation_id()] = pdf_text

            content = (
                "Use the following PDF content to answer "
                "the user's question:\n\n"
                + pdf_text[:5000]
                + "\n\nUser question: "
                + user_message
            )

        # ==================================
        # CONVERSATION HISTORY
        # ==================================

        conversation_id = get_conversation_id()

        history = conversation_store.get(
            conversation_id,
            []
        )

        # Reuse previously uploaded PDF
        pdf_text = pdf_store.get(conversation_id)

        if pdf_text and not pdf and not image:

            content = (
                "Use this previously uploaded PDF content "
                "to answer:\n\n"
                + pdf_text[:5000]
                + "\n\nUser question: "
                + user_message
            )

        messages = [
            {
                "role": "system",
                "content": SYSTEM_PROMPT
            }
        ]

        messages.extend(history)

        messages.append({
            "role": "user",
            "content": content
        })

        # ==================================
        # AI-BASED SMART SEARCH DETECTION
        # ==================================

        if image or pdf:

            use_web_search = False

        else:

            use_web_search = detect_search_intent(
                user_message
            )

        print("Web Search Required:", use_web_search)

        # GROQ BROWSER SEARCH
        

        if use_web_search and not image and not pdf:

            extra["tools"] = [
                {
                    "type": "browser_search"
                }
            ]

            extra["tool_choice"] = "required"

        # GROQ API REQUEST

        response = client.chat.completions.create(

            model=model,

            messages=messages,

            temperature=0.7,

            max_tokens=2000,

            **extra
        )

        bot_reply = (
            response.choices[0].message.content or ""
        )
        debug_log("\n===== FINAL BOT RESPONSE =====")
        debug_log(bot_reply)
        debug_log("===== END RESPONSE =====\n")

        # SAVE CONVERSATION HISTORY

        history.append({
            "role": "user",
            "content": user_message
        })

        history.append({
            "role": "assistant",
            "content": bot_reply
        })

        conversation_store[conversation_id] = (
            history[-MAX_HISTORY_MESSAGES:]
        )

        
        # SEND RESPONSE
        

        return jsonify({
            "reply": bot_reply,
            "remaining": get_session_remaining()
        })

    except Exception as e:

        print("Chat Error:", e)

        return jsonify({
            "error": "Something went wrong. Please try again."
        }), 500


# 11. NEW CHAT ROUTE

@app.route("/new-chat", methods=["POST"])
def new_chat():

    conversation_id = session.get("conversation_id")

    if conversation_id:

        conversation_store.pop(conversation_id, None)

        pdf_store.pop(conversation_id, None)

    session["conversation_id"] = str(uuid.uuid4())

    return jsonify({
        "success": True,
        "message": "New conversation started."
    })


# 12. RUN SERVER


if __name__ == "__main__":

    app.run(
        debug=os.getenv("FLASK_DEBUG") == "1"
    )
