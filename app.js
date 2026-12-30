const categories = [
  { id: "science", name: "Natural Science", icon: "S", color: "#315f50", tint: "#edf2ee", progress: 72, count: 24 },
  { id: "history", name: "World History", icon: "H", color: "#315f50", tint: "#edf2ee", progress: 48, count: 18 },
  { id: "geography", name: "Geography", icon: "G", color: "#315f50", tint: "#edf2ee", progress: 63, count: 21 },
  { id: "art", name: "Arts & Letters", icon: "A", color: "#315f50", tint: "#edf2ee", progress: 35, count: 16 }
];

const questionBank = [
  { category: "Science", question: "Which planet has the shortest day in our solar system?", answers: ["Mercury", "Venus", "Jupiter", "Mars"], correct: 2 },
  { category: "Science", question: "What is the largest organ in the human body?", answers: ["Heart", "Skin", "Liver", "Lungs"], correct: 1 },
  { category: "Science", question: "Which gas do plants absorb during photosynthesis?", answers: ["Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen"], correct: 2 },
  { category: "Science", question: "What force keeps planets in orbit around the Sun?", answers: ["Magnetism", "Gravity", "Friction", "Radiation"], correct: 1 },
  { category: "Science", question: "What is the chemical symbol for gold?", answers: ["Ag", "Au", "Go", "Gd"], correct: 1 },
  { category: "History", question: "Which ancient civilization built Machu Picchu?", answers: ["Maya", "Aztec", "Inca", "Roman"], correct: 2 },
  { category: "History", question: "In which year did the Berlin Wall fall?", answers: ["1987", "1989", "1991", "1993"], correct: 1 },
  { category: "Geography", question: "Which river flows through Paris?", answers: ["Rhine", "Thames", "Seine", "Danube"], correct: 2 },
  { category: "Geography", question: "What is the capital of New Zealand?", answers: ["Auckland", "Wellington", "Christchurch", "Hamilton"], correct: 1 },
  { category: "Arts & Culture", question: "Who painted The Starry Night?", answers: ["Claude Monet", "Vincent van Gogh", "Pablo Picasso", "Paul Cézanne"], correct: 1 }
];

let state = JSON.parse(localStorage.getItem("orbitState") || '{"xp":1840,"streak":7,"level":4,"sound":true}');
let currentQuestions = [];
let currentIndex = 0;
let correctAnswers = 0;
let streak = 0;
let bestStreak = 0;
let seconds = 20;
let timerId = null;
let selectedAnswer = null;

const $ = (id) => document.getElementById(id);

function saveState() {
  localStorage.setItem("orbitState", JSON.stringify(state));
}

function renderCategories() {
  $("categoryGrid").innerHTML = categories.map((item) => `
    <button class="category-card" data-category="${item.id}">
      <span class="category-icon" style="background:${item.tint};color:${item.color}">${item.icon}</span>
      <h3>${item.name}</h3>
      <p>${item.count} challenges</p>
      <span class="mini-progress"><i style="width:${item.progress}%;background:${item.color}"></i></span>
    </button>
  `).join("");

  document.querySelectorAll(".category-card").forEach((card) => {
    card.addEventListener("click", () => startQuiz(card.dataset.category));
  });
}

function updateProgress() {
  const xpNeeded = state.level * 600;
  $("headerLevel").textContent = state.level;
  $("levelNumber").textContent = state.level;
  $("levelInitial").textContent = state.level;
  $("currentXp").textContent = state.xp.toLocaleString();
  $("streakCount").textContent = state.streak;
  const percent = Math.min(100, Math.max(8, (state.xp % xpNeeded) / xpNeeded * 100));
  $("xpBar").style.width = `${percent}%`;
  $("levelInitial").textContent = state.level;
}

function startQuiz(categoryId) {
  const category = categories.find((item) => item.id === categoryId);
  const name = category ? category.name : "Mixed Galaxy";
  let pool = categoryId === "science" || categoryId === "history" || categoryId === "geography" || categoryId === "art"
    ? questionBank.filter((q) => q.category.toLowerCase().includes(categoryId === "art" ? "arts" : categoryId))
    : questionBank;

  if (!pool.length) pool = questionBank.filter((q) => q.category === "Science");
  currentQuestions = [...pool].sort(() => Math.random() - 0.5).slice(0, 5);
  if (currentQuestions.length < 5) currentQuestions = questionBank.filter((q) => q.category === "Science").slice(0, 5);

  currentIndex = 0;
  correctAnswers = 0;
  streak = 0;
  bestStreak = 0;
  $("quizCategory").textContent = name;
  $("questionTotal").textContent = currentQuestions.length;
  $("homeView").hidden = true;
  $("resultsView").hidden = true;
  $("quizView").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
  showQuestion();
}

function showQuestion() {
  clearInterval(timerId);
  selectedAnswer = null;
  seconds = 20;
  const question = currentQuestions[currentIndex];
  $("questionNumber").textContent = currentIndex + 1;
  $("questionKicker").textContent = question.category;
  $("questionText").textContent = question.question;
  $("quizProgress").style.width = `${((currentIndex + 1) / currentQuestions.length) * 100}%`;
  $("nextButton").disabled = true;
  $("nextButton").innerHTML = currentIndex === currentQuestions.length - 1 ? "Finish <span>→</span>" : "Continue <span>→</span>";
  $("answerGrid").innerHTML = question.answers.map((answer, index) => `
    <button class="answer-button" data-index="${index}">
      <span class="answer-letter">${String.fromCharCode(65 + index)}</span>
      <span class="answer-text">${answer}</span>
    </button>
  `).join("");

  document.querySelectorAll(".answer-button").forEach((button) => {
    button.addEventListener("click", () => selectAnswer(Number(button.dataset.index)));
  });
  updateTimer();
  timerId = setInterval(() => {
    seconds--;
    updateTimer();
    if (seconds <= 0) {
      clearInterval(timerId);
      selectAnswer(-1);
    }
  }, 1000);
}

function updateTimer() {
  $("timerText").textContent = seconds;
  const circumference = 113.1;
  $("timerCircle").style.strokeDashoffset = `${circumference * (1 - seconds / 20)}`;
  $("timerRing").style.color = seconds <= 5 ? "#ff806c" : "";
  $("timerCircle").style.stroke = seconds <= 5 ? "#ff806c" : "";
}

function selectAnswer(index) {
  if (selectedAnswer !== null) return;
  clearInterval(timerId);
  selectedAnswer = index;
  const question = currentQuestions[currentIndex];
  const buttons = document.querySelectorAll(".answer-button");

  buttons.forEach((button, buttonIndex) => {
    button.disabled = true;
    if (buttonIndex === question.correct) button.classList.add("correct");
    if (buttonIndex === index && index !== question.correct) button.classList.add("wrong");
  });

  if (index === question.correct) {
    correctAnswers++;
    streak++;
    bestStreak = Math.max(bestStreak, streak);
  } else {
    streak = 0;
  }
  $("nextButton").disabled = false;
}

function finishQuiz() {
  clearInterval(timerId);
  const xp = correctAnswers * 50 + (seconds > 0 ? 25 : 0);
  state.xp += xp;
  if (state.xp >= state.level * 600) state.level++;
  state.streak = correctAnswers >= 3 ? state.streak + 1 : state.streak;
  saveState();
  updateProgress();

  $("correctCount").textContent = correctAnswers;
  $("xpEarned").textContent = xp;
  $("bestStreak").textContent = bestStreak;
  $("resultTitle").textContent = correctAnswers >= 4 ? "Great orbit!" : correctAnswers >= 2 ? "Nice flight!" : "Keep exploring!";
  $("resultSubtitle").textContent = `You answered ${correctAnswers} of ${currentQuestions.length} questions correctly.`;
  $("quizView").hidden = true;
  $("resultsView").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showHome() {
  clearInterval(timerId);
  $("quizView").hidden = true;
  $("resultsView").hidden = true;
  $("homeView").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 1800);
}

$("dailyButton").addEventListener("click", () => startQuiz("science"));
$("closeQuiz").addEventListener("click", showHome);
$("homeButton").addEventListener("click", showHome);
$("resultsHome").addEventListener("click", showHome);
$("nextButton").addEventListener("click", () => {
  if ($("nextButton").disabled) return;
  currentIndex++;
  if (currentIndex < currentQuestions.length) showQuestion();
  else finishQuiz();
});
$("soundButton").addEventListener("click", () => {
  state.sound = !state.sound;
  saveState();
  showToast(state.sound ? "Sound on" : "Sound off");
});
$("profileButton").addEventListener("click", () => showToast(`Level ${state.level} explorer · ${state.xp.toLocaleString()} XP`));
$("viewAllButton").addEventListener("click", () => showToast("All learning paths are listed below"));

renderCategories();
updateProgress();
