"use strict";

const HISTORY_STORAGE_KEY = "miniQuizSO.sessionHistory";
const QUESTIONS_PER_SESSION = 10;
const SECONDS_PER_EXAM_QUESTION = 60;

const appState = {
  questionBank: null,
  loadError: null,
  currentView: "home",
  pendingMode: null,
  session: null,
  lastQuestionIds: []
};

const elements = {
  home: document.querySelector("#home-view"),
  quiz: document.querySelector("#quiz-view"),
  result: document.querySelector("#result-view"),
  error: document.querySelector("#error-view"),
  modeIndicator: document.querySelector("#mode-indicator"),
  timer: document.querySelector("#exam-timer"),
  questionPosition: document.querySelector("#question-position"),
  progressCaption: document.querySelector("#progress-caption"),
  progressTrack: document.querySelector(".progress-track"),
  progressFill: document.querySelector("#progress-fill"),
  practicalLabel: document.querySelector("#practical-label"),
  topicLabel: document.querySelector("#topic-label"),
  difficultyLabel: document.querySelector("#difficulty-label"),
  questionText: document.querySelector("#question-text"),
  questionReference: document.querySelector("#question-reference"),
  answerForm: document.querySelector("#answer-form"),
  answerInput: document.querySelector("#answer-input"),
  answerFeedback: document.querySelector("#answer-feedback"),
  feedbackTitle: document.querySelector("#feedback-title"),
  correctAnswer: document.querySelector("#correct-answer"),
  explanationText: document.querySelector("#explanation-text"),
  submitAnswer: document.querySelector("#submit-answer"),
  nextQuestion: document.querySelector("#next-question"),
  resultMode: document.querySelector("#result-mode"),
  resultCategory: document.querySelector("#result-category"),
  storageNotice: document.querySelector("#storage-notice"),
  resultTotal: document.querySelector("#result-total"),
  resultCorrect: document.querySelector("#result-correct"),
  resultIncorrect: document.querySelector("#result-incorrect"),
  resultUnanswered: document.querySelector("#result-unanswered"),
  resultScore: document.querySelector("#result-score"),
  resultAccuracy: document.querySelector("#result-accuracy"),
  resultDuration: document.querySelector("#result-duration"),
  reviewList: document.querySelector("#review-list"),
  exitModal: document.querySelector("#exit-modal")
};

const views = {
  home: elements.home,
  quiz: elements.quiz,
  result: elements.result,
  error: elements.error
};

const pageTitles = {
  home: "Mini Quiz Sistem Operasi",
  quiz: "Quiz | Mini Quiz Sistem Operasi",
  result: "Result | Mini Quiz Sistem Operasi",
  error: "Bank Soal Tidak Tersedia | Mini Quiz Sistem Operasi"
};

function showView(viewName) {
  if (!views[viewName]) {
    return;
  }

  appState.currentView = viewName;
  Object.entries(views).forEach(([name, element]) => {
    element.hidden = name !== viewName;
  });
  document.title = pageTitles[viewName];
}

function normalizeAnswer(answer) {
  return String(answer == null ? "" : answer).trim().replace(/\s+/g, " ");
}

function validateAnswer(answer, acceptedAnswers) {
  const normalized = normalizeAnswer(answer);
  if (!normalized || !Array.isArray(acceptedAnswers)) {
    return false;
  }

  return acceptedAnswers.some((acceptedAnswer) =>
    normalizeAnswer(acceptedAnswer) === normalized
  );
}

function shuffle(items) {
  const shuffled = items.slice();
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function selectRandomQuestions(questions, requestedCount = QUESTIONS_PER_SESSION) {
  const count = Math.min(requestedCount, questions.length);
  const groups = new Map();
  questions.forEach((question) => {
    const practical = question.practical == null ? "unknown" : question.practical;
    if (!groups.has(practical)) {
      groups.set(practical, []);
    }
    groups.get(practical).push(question);
  });

  const practicals = shuffle(Array.from(groups.keys()));
  practicals.forEach((practical) => {
    groups.set(practical, shuffle(groups.get(practical)));
  });

  const selected = [];
  while (selected.length < count) {
    let addedQuestion = false;
    for (const practical of practicals) {
      const question = groups.get(practical).pop();
      if (question) {
        selected.push(question);
        addedQuestion = true;
        if (selected.length === count) {
          break;
        }
      }
    }
    if (!addedQuestion) {
      break;
    }
  }

  return shuffle(selected);
}

function getDifficultyLabel(difficulty) {
  const labels = {
    easy: "Mudah",
    medium: "Sedang",
    hard: "Sulit"
  };
  return labels[difficulty] || String(difficulty || "");
}

function getReferenceLabel(reference) {
  if (!reference) {
    return "";
  }

  const parts = [];
  if (reference.module) {
    parts.push(reference.module);
  }
  if (reference.practical != null) {
    parts.push(`Praktikum ${reference.practical}`);
  }
  if (reference.printedPage != null) {
    parts.push(`halaman ${reference.printedPage}`);
  }
  return parts.join(" · ");
}

function formatClock(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatDuration(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

function setBeforeUnloadWarning(enabled) {
  if (enabled) {
    window.addEventListener("beforeunload", handleBeforeUnload);
  } else {
    window.removeEventListener("beforeunload", handleBeforeUnload);
  }
}

function handleBeforeUnload(event) {
  if (!appState.session || appState.session.mode !== "exam" || appState.session.completed) {
    return;
  }

  event.preventDefault();
  event.returnValue = "";
}

function loadQuestionBank() {
  return fetch("data/bank_soal_sistem_operasi.json")
    .then((response) => {
      if (!response.ok) {
        throw new Error(`Permintaan bank soal gagal (${response.status}).`);
      }
      return response.json();
    })
    .then((bank) => {
      if (!bank || !Array.isArray(bank.questions)) {
        throw new TypeError("Struktur bank soal tidak memiliki daftar questions yang valid.");
      }
      const hasInvalidAnswers = bank.questions.some((question) =>
        !question || !Array.isArray(question.acceptedAnswers) ||
        question.acceptedAnswers.some((answer) => typeof answer !== "string")
      );
      if (hasInvalidAnswers) {
        throw new TypeError("Satu atau lebih soal tidak memiliki acceptedAnswers yang valid.");
      }

      appState.questionBank = bank;
      if (appState.pendingMode) {
        const mode = appState.pendingMode;
        appState.pendingMode = null;
        startSession(mode);
      }
      return bank;
    })
    .catch((error) => {
      appState.loadError = error;
      appState.pendingMode = null;
      showView("error");
      console.error("Gagal memuat bank soal:", error);
      return null;
    });
}

function startSession(mode, previousQuestionIds = []) {
  if (!appState.questionBank || !["study", "exam"].includes(mode)) {
    return;
  }

  const questions = selectRandomQuestions(appState.questionBank.questions);
  if (!questions.length) {
    appState.loadError = new Error("Bank soal tidak memiliki pertanyaan.");
    showView("error");
    return;
  }

  const currentIds = questions.map((question) => question.id);
  const sameQuestionSet = currentIds.length === previousQuestionIds.length &&
    currentIds.every((id) => previousQuestionIds.includes(id));
  if (sameQuestionSet && appState.questionBank.questions.length > questions.length) {
    const previousSet = new Set(previousQuestionIds);
    const alternatives = appState.questionBank.questions.filter((question) => !previousSet.has(question.id));
    if (alternatives.length) {
      questions.splice(0, questions.length, ...selectRandomQuestions(alternatives));
    }
  }

  appState.lastQuestionIds = questions.map((question) => question.id);
  appState.session = {
    id: createSessionId(),
    mode,
    questions,
    answers: new Array(questions.length).fill(null),
    currentIndex: 0,
    startedAt: Date.now(),
    deadline: null,
    timerId: null,
    locked: false,
    completed: false
  };

  setBeforeUnloadWarning(mode === "exam");
  showView("quiz");
  renderQuestion();
}

function createSessionId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function renderQuestion() {
  const session = appState.session;
  if (!session) {
    return;
  }

  const question = session.questions[session.currentIndex];
  session.locked = false;
  elements.modeIndicator.textContent = session.mode === "study" ? "STUDY MODE" : "EXAM MODE";
  elements.questionPosition.textContent = `Soal ${session.currentIndex + 1} dari ${session.questions.length}`;
  elements.progressCaption.textContent = `${Math.round(((session.currentIndex + 1) / session.questions.length) * 100)}%`;
  const progress = ((session.currentIndex + 1) / session.questions.length) * 100;
  elements.progressFill.style.width = `${progress}%`;
  elements.progressTrack.setAttribute("aria-valuenow", String(Math.round(progress)));
  elements.practicalLabel.textContent = `Praktikum ${question.practical}`;
  elements.topicLabel.textContent = question.topic || "";
  elements.difficultyLabel.textContent = getDifficultyLabel(question.difficulty);
  elements.questionText.textContent = question.question;
  elements.questionReference.textContent = getReferenceLabel(question.reference);
  elements.questionReference.hidden = !elements.questionReference.textContent;
  elements.answerInput.value = "";
  elements.answerInput.disabled = false;
  elements.answerFeedback.hidden = true;
  elements.answerFeedback.className = "answer-feedback";
  elements.correctAnswer.hidden = true;
  elements.explanationText.textContent = "";
  elements.submitAnswer.hidden = session.mode !== "study";
  elements.nextQuestion.hidden = session.mode !== "exam";
  elements.nextQuestion.textContent = session.currentIndex === session.questions.length - 1
    ? "FINISH EXAM"
    : "NEXT QUESTION";
  elements.timer.hidden = session.mode !== "exam";

  if (session.mode === "exam") {
    startQuestionTimer();
  } else {
    clearQuestionTimer();
  }
  elements.answerInput.focus();
}

function clearQuestionTimer() {
  if (appState.session && appState.session.timerId !== null) {
    window.clearInterval(appState.session.timerId);
    appState.session.timerId = null;
  }
}

function startQuestionTimer() {
  const session = appState.session;
  clearQuestionTimer();
  session.deadline = Date.now() + SECONDS_PER_EXAM_QUESTION * 1000;
  updateExamTimer();
  if (!session.completed) {
    session.timerId = window.setInterval(updateExamTimer, 250);
  }
}

function updateExamTimer() {
  const session = appState.session;
  if (!session || session.mode !== "exam" || session.completed) {
    return;
  }

  const remaining = Math.max(0, Math.ceil((session.deadline - Date.now()) / 1000));
  elements.timer.textContent = formatClock(remaining);
  elements.timer.classList.toggle("is-low", remaining <= 10);
  if (remaining === 0) {
    recordExamAnswer("", true);
  }
}

function handleStudySubmit() {
  const session = appState.session;
  if (!session || session.mode !== "study" || session.locked) {
    return;
  }

  const question = session.questions[session.currentIndex];
  const response = elements.answerInput.value;
  const normalized = normalizeAnswer(response);
  const isCorrect = validateAnswer(response, question.acceptedAnswers);
  const answer = {
    response,
    isCorrect,
    unanswered: normalized.length === 0,
    timedOut: false
  };
  session.answers[session.currentIndex] = answer;
  session.locked = true;
  elements.answerInput.disabled = true;
  elements.submitAnswer.hidden = true;

  const status = answer.unanswered ? "unanswered" : isCorrect ? "correct" : "incorrect";
  elements.answerFeedback.className = `answer-feedback is-${status}`;
  elements.answerFeedback.hidden = false;
  elements.feedbackTitle.textContent = answer.unanswered
    ? "Belum dijawab"
    : isCorrect
      ? "Jawaban benar"
      : "Jawaban belum tepat";
  elements.correctAnswer.hidden = isCorrect;
  elements.correctAnswer.textContent = `Jawaban yang benar: ${question.acceptedAnswers.join(" / ")}`;
  elements.explanationText.textContent = question.explanation || "";
  elements.nextQuestion.textContent = session.currentIndex === session.questions.length - 1
    ? "LIHAT HASIL"
    : "NEXT QUESTION";
  elements.nextQuestion.hidden = false;
  elements.nextQuestion.focus();
}

function recordExamAnswer(response, timedOut) {
  const session = appState.session;
  if (!session || session.mode !== "exam" || session.locked || session.completed) {
    return;
  }

  const question = session.questions[session.currentIndex];
  const value = timedOut ? "" : response;
  const normalized = normalizeAnswer(value);
  session.answers[session.currentIndex] = {
    response: value,
    isCorrect: validateAnswer(value, question.acceptedAnswers),
    unanswered: normalized.length === 0,
    timedOut
  };
  session.locked = true;
  clearQuestionTimer();
  moveToNextQuestion();
}

function handleNextQuestion() {
  const session = appState.session;
  if (!session || session.completed) {
    return;
  }

  if (session.mode === "study") {
    if (session.locked) {
      moveToNextQuestion();
    }
    return;
  }

  if (Date.now() >= session.deadline) {
    recordExamAnswer("", true);
    return;
  }
  recordExamAnswer(elements.answerInput.value, false);
}

function moveToNextQuestion() {
  const session = appState.session;
  if (!session || session.completed) {
    return;
  }

  clearQuestionTimer();
  if (session.currentIndex + 1 >= session.questions.length) {
    finishSession();
    return;
  }

  session.currentIndex += 1;
  renderQuestion();
}

function calculateResult(session) {
  const counts = {
    correct: 0,
    incorrect: 0,
    unanswered: 0
  };

  session.answers.forEach((answer) => {
    if (!answer || answer.unanswered) {
      counts.unanswered += 1;
    } else if (answer.isCorrect) {
      counts.correct += 1;
    } else {
      counts.incorrect += 1;
    }
  });

  const total = session.questions.length;
  const score = total ? Math.round((counts.correct / total) * 100) : 0;
  const accuracy = total ? Math.round((counts.correct / total) * 100) : 0;
  const durationSeconds = Math.max(0, Math.round((Date.now() - session.startedAt) / 1000));

  return {
    id: session.id,
    mode: session.mode,
    completedAt: new Date().toISOString(),
    totalQuestions: total,
    correct: counts.correct,
    incorrect: counts.incorrect,
    unanswered: counts.unanswered,
    score,
    accuracy,
    durationSeconds,
    questions: session.questions,
    answers: session.answers
  };
}

function calculateHistoryTotals(sessions) {
  const totals = {
    completedSessions: sessions.length,
    studySessions: 0,
    examSessions: 0,
    totalCorrect: 0,
    totalIncorrect: 0,
    totalUnanswered: 0,
    averageScore: 0
  };

  sessions.forEach((session) => {
    if (session.mode === "study") {
      totals.studySessions += 1;
    } else if (session.mode === "exam") {
      totals.examSessions += 1;
    }
    totals.totalCorrect += Number(session.correct) || 0;
    totals.totalIncorrect += Number(session.incorrect) || 0;
    totals.totalUnanswered += Number(session.unanswered) || 0;
  });

  totals.averageScore = sessions.length
    ? Math.round(sessions.reduce((sum, session) => sum + (Number(session.score) || 0), 0) / sessions.length)
    : 0;
  return totals;
}

function loadHistory() {
  const serialized = window.localStorage.getItem(HISTORY_STORAGE_KEY);
  if (serialized === null) {
    return { sessions: [] };
  }

  const history = JSON.parse(serialized);
  if (Array.isArray(history)) {
    return { sessions: history };
  }
  if (!history || !Array.isArray(history.sessions)) {
    throw new TypeError("Format riwayat sesi tidak valid.");
  }
  return history;
}

function saveCompletedSession(result) {
  const history = loadHistory();
  const sessions = history.sessions.concat({
    id: result.id,
    mode: result.mode,
    completedAt: result.completedAt,
    totalQuestions: result.totalQuestions,
    correct: result.correct,
    incorrect: result.incorrect,
    unanswered: result.unanswered,
    score: result.score,
    accuracy: result.accuracy,
    durationSeconds: result.durationSeconds
  });
  const savedHistory = {
    sessions,
    totals: calculateHistoryTotals(sessions)
  };
  window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(savedHistory));
}

function finishSession() {
  const session = appState.session;
  if (!session || session.completed) {
    return;
  }

  clearQuestionTimer();
  session.completed = true;
  setBeforeUnloadWarning(false);
  const result = calculateResult(session);
  let storageError = null;
  try {
    saveCompletedSession(result);
  } catch (error) {
    storageError = error;
    console.error("Gagal menyimpan riwayat sesi:", error);
  }
  renderResult(result, storageError);
}

function getResultCategory(score) {
  if (score >= 90) {
    return "Excellent";
  }
  if (score >= 80) {
    return "Very Good";
  }
  if (score >= 70) {
    return "Good";
  }
  if (score >= 60) {
    return "Fair";
  }
  return "Keep Practicing";
}

function appendReviewText(parent, label, value, className = "review-answer") {
  const paragraph = document.createElement("p");
  paragraph.className = className;
  const labelElement = document.createElement("strong");
  labelElement.textContent = `${label}: `;
  const valueElement = document.createElement("span");
  valueElement.textContent = value;
  paragraph.append(labelElement, valueElement);
  parent.appendChild(paragraph);
}

function renderReview(result) {
  elements.reviewList.replaceChildren();
  result.questions.forEach((question, index) => {
    const answer = result.answers[index];
    const status = !answer || answer.unanswered
      ? "unanswered"
      : answer.isCorrect
        ? "correct"
        : "incorrect";
    const statusLabel = status === "correct"
      ? "Benar"
      : status === "unanswered"
        ? "Tidak dijawab"
        : "Salah";
    const details = document.createElement("details");
    details.className = "review-item";
    details.dataset.status = status;

    const summary = document.createElement("summary");
    summary.textContent = `Soal ${index + 1} · ${question.topic || ""} · ${statusLabel}`;
    details.appendChild(summary);

    const body = document.createElement("div");
    body.className = "review-body";
    const prompt = document.createElement("p");
    prompt.className = "review-question";
    prompt.textContent = question.question;
    body.appendChild(prompt);
    appendReviewText(body, "Jawaban Anda", answer && answer.response
      ? answer.response
      : "Tidak dijawab");
    appendReviewText(body, "Jawaban yang benar", question.acceptedAnswers.join(" / "), "review-correct-answer");
    if (question.explanation) {
      appendReviewText(body, "Pembahasan", question.explanation, "review-explanation");
    }
    const reference = getReferenceLabel(question.reference);
    if (reference) {
      appendReviewText(body, "Sumber", reference, "review-reference");
    }
    details.appendChild(body);
    elements.reviewList.appendChild(details);
  });
}

function renderResult(result, storageError) {
  elements.resultMode.textContent = result.mode === "study" ? "Study Mode" : "Exam Mode";
  elements.resultCategory.textContent = getResultCategory(result.score);
  elements.resultTotal.textContent = String(result.totalQuestions);
  elements.resultCorrect.textContent = String(result.correct);
  elements.resultIncorrect.textContent = String(result.incorrect);
  elements.resultUnanswered.textContent = String(result.unanswered);
  elements.resultScore.textContent = String(result.score);
  elements.resultAccuracy.textContent = `${result.accuracy}%`;
  elements.resultDuration.textContent = formatDuration(result.durationSeconds);
  elements.storageNotice.hidden = !storageError;
  elements.storageNotice.textContent = storageError
    ? "Sesi selesai, tetapi riwayat tidak dapat disimpan di perangkat ini."
    : "";
  renderReview(result);
  showView("result");
  elements.result.querySelector('[data-action="retry"]').focus();
}

function openExitConfirmation() {
  if (!appState.session || appState.session.mode !== "exam") {
    leaveSession();
    return;
  }
  elements.exitModal.hidden = false;
  elements.exitModal.querySelector('[data-action="stay"]').focus();
}

function closeExitConfirmation() {
  elements.exitModal.hidden = true;
  elements.quiz.querySelector('[data-action="exit"]').focus();
}

function leaveSession() {
  clearQuestionTimer();
  setBeforeUnloadWarning(false);
  appState.session = null;
  elements.exitModal.hidden = true;
  showView("home");
  elements.home.querySelector(".study-button").focus();
}

function handleClick(event) {
  const viewButton = event.target.closest("[data-view]");
  if (viewButton && !appState.loadError) {
    const mode = viewButton.dataset.view;
    if (mode === "home") {
      leaveSession();
    } else if (mode === "study" || mode === "exam") {
      if (appState.questionBank) {
        startSession(mode);
      } else {
        appState.pendingMode = mode;
      }
    }
    return;
  }

  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) {
    return;
  }

  switch (actionButton.dataset.action) {
    case "exit":
      openExitConfirmation();
      break;
    case "retry": {
      const mode = appState.session ? appState.session.mode : "study";
      const previousQuestionIds = appState.lastQuestionIds;
      startSession(mode, previousQuestionIds);
      break;
    }
    case "home":
      leaveSession();
      break;
    case "stay":
      closeExitConfirmation();
      break;
    case "confirm-exit":
      leaveSession();
      break;
    case "next":
      handleNextQuestion();
      break;
    default:
      break;
  }
}

function handleFormSubmit(event) {
  event.preventDefault();
  if (!appState.session) {
    return;
  }

  if (appState.session.mode === "study") {
    handleStudySubmit();
  } else {
    handleNextQuestion();
  }
}

document.addEventListener("click", handleClick);
document.addEventListener("submit", (event) => {
  if (event.target === elements.answerForm) {
    handleFormSubmit(event);
  }
});
document.addEventListener("keydown", (event) => {
  if (!elements.exitModal.hidden && event.key === "Escape") {
    closeExitConfirmation();
  }
});

loadQuestionBank();
