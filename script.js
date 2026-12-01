
// MyMoment - Personal Productivity Workspace

document.addEventListener("DOMContentLoaded", () => {

    const $ = selector => document.querySelector(selector);
    const $$ = selector => document.querySelectorAll(selector);

    // LOCAL STORAGE

    function load(key, fallback) {
        try {
            return JSON.parse(localStorage.getItem(key)) ?? fallback;
        } catch {
            return fallback;
        }
    }

    function store(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (error) {
            console.warn("Storage unavailable", error);
        }
    }

    function escapeHTML(value) {
        const element = document.createElement("div");
        element.textContent = String(value ?? "");
        return element.innerHTML;
    }

    function today() {
        const date = new Date();
        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function newId() {
        return Date.now() + Math.floor(Math.random() * 1000);
    }

    // APPLICATION DATA

    let tasks = load("mymoment_tasks", [
        {
            id: 1,
            title: "Finish research proposal",
            category: "University",
            duration: 45,
            priority: "high",
            difficulty: "hard",
            completed: false
        },
        {
            id: 2,
            title: "Review portfolio case study",
            category: "Career",
            duration: 30,
            priority: "medium",
            difficulty: "moderate",
            completed: false
        },
        {
            id: 3,
            title: "Book a study room",
            category: "Personal",
            duration: 5,
            priority: "low",
            difficulty: "easy",
            completed: false
        }
    ]);

    let habits = load("mymoment_habits", [
        { id: 1, title: "Read 10 pages", completed: false },
        { id: 2, title: "Move for 20 minutes", completed: false },
        { id: 3, title: "Plan tomorrow", completed: false }
    ]);

    let goals = load("mymoment_goals", [
        {
            id: 1,
            title: "Build my design portfolio",
            progress: 0
        }
    ]);

    let checkIn = load("mymoment_checkin", {
        energy: "steady",
        time: 60,
        difficulty: "overwhelmed"
    });

    let focusMinutes = load("mymoment_focus", 0);
    let sessions = load("mymoment_sessions", []);
    let currentPlan = null;

    if (checkIn.difficulty === "Feeling overwhelmed") {
        checkIn.difficulty = "overwhelmed";
    }

    if (load("mymoment_habit_date", "") !== today()) {
        habits.forEach(habit => habit.completed = false);
        store("mymoment_habit_date", today());
    }

    function saveData() {
        store("mymoment_tasks", tasks);
        store("mymoment_habits", habits);
        store("mymoment_goals", goals);
        store("mymoment_checkin", checkIn);
        store("mymoment_focus", focusMinutes);
        store("mymoment_sessions", sessions);
    }

    // CURRENT DATE

    $("#current-date").textContent =
        new Date().toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric"
        });

    // NAVIGATION

    const pages = {
        day: {
            title: "My Day",
            description: "Make time for what matters."
        },
        tasks: {
            title: "My Tasks",
            description: "Organize your responsibilities."
        },
        focus: {
            title: "My Focus",
            description: "Create space for deep work."
        },
        habits: {
            title: "My Habits",
            description: "Small actions create lasting change."
        },
        future: {
            title: "My Future",
            description: "Build the future you want."
        },
        insights: {
            title: "My Insights",
            description: "Understand your productivity patterns."
        }
    };

    function showPage(pageId) {

        if (!pages[pageId]) return;

        $$(".page").forEach(page => {
            page.classList.toggle("active", page.id === pageId);
        });

        $$(".nav-item").forEach(button => {

            const active = button.dataset.page === pageId;

            button.classList.toggle("active", active);

            if (active) {
                button.setAttribute("aria-current", "page");
            } else {
                button.removeAttribute("aria-current");
            }
        });

        $("#page-title").textContent = pages[pageId].title;
        $("#page-description").textContent = pages[pageId].description;

        window.scrollTo(0, 0);
    }

    $$(".nav-item").forEach(button => {
        button.addEventListener("click", () => {
            showPage(button.dataset.page);
        });
    });

    // DAILY CHECK-IN

    function restoreCheckIn() {

        $$(".options[data-group] button").forEach(button => {

            const group = button.closest(".options").dataset.group;

            const selected =
                String(checkIn[group]) === button.dataset.value;

            button.classList.toggle("selected", selected);
            button.setAttribute("aria-pressed", selected);
        });
    }

    $$(".options[data-group] button").forEach(button => {

        button.addEventListener("click", () => {

            const group = button.closest(".options").dataset.group;

            checkIn[group] = group === "time"
                ? Number(button.dataset.value)
                : button.dataset.value;

            currentPlan = null;

            $("#personalized-plan").hidden = true;

            restoreCheckIn();
            saveData();
            renderTasks();
            renderBreakdown();
        });
    });

    // TASK RECOMMENDATION ENGINE

    function taskScore(task) {

        let score = 0;

        const priorities = {
            high: 30,
            medium: 20,
            low: 10
        };

        score += priorities[task.priority] || 0;

        if (task.duration <= checkIn.time) {
            score += 25;
        } else {
            score -= 10;
        }

        if (checkIn.energy === "low") {

            if (task.difficulty === "easy") score += 30;
            if (task.difficulty === "hard") score -= 20;

        } else if (checkIn.energy === "high") {

            if (task.difficulty === "hard") score += 15;

        } else {

            if (task.difficulty === "moderate") score += 10;
        }

        if (task.deadline) {

            const deadline = new Date(task.deadline + "T23:59:59");
            const days = (deadline - new Date()) / 86400000;

            if (days <= 1) score += 30;
            else if (days <= 3) score += 20;
            else if (days <= 7) score += 10;
        }

        switch (checkIn.difficulty) {

            case "overwhelmed":
                if (task.duration <= 15) score += 20;
                if (task.difficulty === "easy") score += 10;
                break;

            case "motivation":
                if (task.duration <= 15) score += 25;
                break;

            case "fear":
                if (task.difficulty === "easy") score += 15;
                break;

            case "distractions":
                if (task.duration <= 25) score += 15;
                break;

            case "priorities":
                if (task.priority === "high") score += 25;
                break;
        }

        return score;
    }

    function recommendedTasks() {

        return tasks
            .filter(task => !task.completed)
            .sort((a, b) => taskScore(b) - taskScore(a));
    }

    // TASK DISPLAY

    function taskHTML(task) {

        return `
            <div class="task-item ${task.completed ? "completed" : ""}">

                <input
                    type="checkbox"
                    data-task-id="${task.id}"
                    aria-label="Complete task"
                    ${task.completed ? "checked" : ""}
                >

                <div class="task-info">

                    <strong>${escapeHTML(task.title)}</strong>

                    <p>
                        ${escapeHTML(task.category)} ·
                        ${Number(task.duration)} min ·
                        ${escapeHTML(task.difficulty)}
                    </p>

                    ${task.deadline ? `
                        <p>Due: ${escapeHTML(task.deadline)}</p>
                    ` : ""}

                </div>

                <span class="priority ${escapeHTML(task.priority)}">
                    ${escapeHTML(task.priority)}
                </span>

                <button
                    class="delete-btn"
                    data-delete-task="${task.id}"
                    aria-label="Delete task">
                    ×
                </button>

            </div>
        `;
    }

    function renderTasks() {

        $("#recommended-tasks").innerHTML =
            recommendedTasks().slice(0, 3).map(taskHTML).join("") ||
            "<p>No pending tasks. You're all caught up!</p>";

        $("#task-list").innerHTML =
            tasks.map(taskHTML).join("") ||
            "<p>No tasks yet. Add your first task.</p>";

        renderStats();
    }

    // PERSONALIZED PLAN

    const advice = {

        overwhelmed:
            "You don't need to finish everything. Focus on one manageable step.",

        motivation:
            "Start with a small win. Progress creates momentum.",

        fear:
            "Your first attempt does not need to be perfect. Just get started.",

        distractions:
            "Remove distractions and give your attention to one task.",

        priorities:
            "Focus on the most important task before moving to the next one."
    };

    function buildSteps(task, availableTime) {

        const budget = Math.max(
            1,
            Math.min(Number(task.duration), availableTime)
        );

        const title = task.title.toLowerCase();

        let actions;

        // Context-specific task templates

        if (/appointment|book|reservation/.test(title)) {

            actions = [
                "Find the relevant website or contact",
                "Gather the required information",
                "Check availability and complete the booking"
            ];

        } else if (/research|essay|report|proposal|assignment/.test(title)) {

            actions = [
                "Review the instructions and requirements",
                "Outline the main ideas",
                "Work on the first section"
            ];

        } else if (/study|exam|revision|review/.test(title)) {

            actions = [
                "Prepare your study materials",
                "Identify the key topics",
                "Review the most important concepts"
            ];

        } else if (/portfolio|design|website|project/.test(title)) {

            actions = [
                "Review the project requirements",
                "Choose the next deliverable",
                "Work on the selected deliverable"
            ];

        } else if (/email|message|contact/.test(title)) {

            actions = [
                "Identify the purpose of the message",
                "Write a first draft",
                "Review and send the message"
            ];

        } else if (/apply|application|resume|cv/.test(title)) {

            actions = [
                "Review the application requirements",
                "Prepare the relevant documents",
                "Work on the application"
            ];

        } else {

            actions = [
                "Prepare the materials you need",
                "Identify the smallest useful action",
                "Work on that action"
            ];
        }

        if (checkIn.difficulty === "distractions") {
            actions[0] = "Silence notifications and prepare your workspace";
        }

        if (checkIn.difficulty === "fear") {
            actions[1] = "Create a rough first attempt without judging it";
        }

        if (checkIn.difficulty === "priorities") {
            actions[1] = "Identify the most important part of the task";
        }

        if (budget === 1) {

            return [{
                title: actions[0],
                duration: 1
            }];
        }

        if (budget === 2) {

            return [
                { title: actions[0], duration: 1 },
                { title: actions[1], duration: 1 }
            ];
        }

        const first = Math.max(1, Math.floor(budget * 0.2));
        const second = Math.max(1, Math.floor(budget * 0.3));
        const third = budget - first - second;

        return [
            { title: actions[0], duration: first },
            { title: actions[1], duration: second },
            { title: actions[2], duration: third }
        ];
    }

    function stepsHTML(steps, interactive = false) {

        return steps.map((step, index) => `

            <div class="step-item">

                ${interactive ? `
                    <input
                        type="checkbox"
                        data-plan-step="${index}"
                        aria-label="Complete step ${index + 1}"
                        ${step.completed ? "checked" : ""}
                    >
                ` : `
                    <span class="step-number">
                        ${String(index + 1).padStart(2, "0")}
                    </span>
                `}

                <span style="${step.completed
                    ? "text-decoration:line-through;"
                    : ""}">
                    ${escapeHTML(step.title)}
                </span>

                <span class="step-time">
                    ${step.duration} min
                </span>

            </div>

        `).join("");
    }

    function generatePlan() {

        const pending = recommendedTasks();
        const container = $("#personalized-plan");

        container.hidden = false;

        if (!pending.length) {

            currentPlan = null;

            container.innerHTML = `
                <h2>Your personalized plan</h2>
                <p>You have no pending tasks.</p>
                <p>Add a task to create your action plan.</p>
                <button class="primary-btn" id="plan-add-task">
                    Add a task
                </button>
            `;

            return;
        }

        const task = pending[0];

        const steps = buildSteps(task, Number(checkIn.time));

        currentPlan = {
            taskId: task.id,
            title: task.title,
            steps,
            duration: steps.reduce(
                (total, step) => total + step.duration, 0
            )
        };

        renderPlan();
        renderBreakdown();

        container.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });
    }

    function renderPlan() {

        if (!currentPlan) return;

        const container = $("#personalized-plan");

        const task = tasks.find(
            item => item.id === currentPlan.taskId
        );

        if (!task) return;

        const completed = currentPlan.steps.filter(
            step => step.completed
        ).length;

        const progress = Math.round(
            completed / currentPlan.steps.length * 100
        );

        const remaining = Math.max(
            0,
            Number(checkIn.time) - currentPlan.duration
        );

        const partial = currentPlan.duration < task.duration;

        container.hidden = false;

        container.innerHTML = `

            <p style="color:#80629B; font-weight:600;">
                YOUR PERSONALIZED WORKSPACE
            </p>

            <h2>Your personalized plan</h2>

            <p>${escapeHTML(advice[checkIn.difficulty] || advice.overwhelmed)}</p>

            <div class="goal-item">

                <h4>Recommended task</h4>

                <h3>${escapeHTML(task.title)}</h3>

                <p>
                    ${escapeHTML(task.priority)} priority ·
                    ${escapeHTML(task.difficulty)} ·
                    ${task.duration} min total
                </p>

                <p>
                    ${partial
                        ? "Start with part of this task today."
                        : "This task fits your available time."}
                </p>

            </div>

            <div style="
                background:#EEF1E8;
                border-radius:12px;
                padding:20px;
                margin-bottom:20px;">

                <h2>${currentPlan.duration}-minute action plan</h2>

                ${stepsHTML(currentPlan.steps, true)}

                <div class="progress-bar">

                    <div
                        class="progress-fill"
                        style="width:${progress}%">
                    </div>

                </div>

                <p>${completed} of ${currentPlan.steps.length} steps completed</p>

                <p>
                    Total planned time:
                    ${currentPlan.duration} min
                </p>

                <p>
                    Remaining available time:
                    ${remaining} min
                </p>

            </div>

            <button class="primary-btn" id="start-plan">
                Start my ${currentPlan.duration}-minute plan
            </button>

            ${progress === 100 ? `
                <p style="margin-top:15px;color:#4C6B50;">
                    Action plan completed. Great progress!
                </p>
            ` : ""}

        `;
    }

    $("#generate-plan").addEventListener("click", generatePlan);

    // TASK BREAKDOWN

    function renderBreakdown() {

        const container = $("#task-steps");

        const task = recommendedTasks()[0];

        if (!task) {

            container.innerHTML = "<p>No pending tasks.</p>";
            return;
        }

        const steps = currentPlan
            ? currentPlan.steps
            : buildSteps(task, Number(checkIn.time));

        container.innerHTML = `
            <h4>${escapeHTML(task.title)}</h4>
            ${stepsHTML(steps)}
        `;
    }

    function invalidatePlan() {

        currentPlan = null;
        $("#personalized-plan").hidden = true;
    }

    // CREATE TASK

    const modal = $("#task-modal");

    function openTaskModal() {

        $("#task-deadline").value = today();
        modal.showModal();
    }

    $("#add-task").addEventListener("click", openTaskModal);

    $("#close-modal").addEventListener("click", () => {
        modal.close();
    });

    $("#task-form").addEventListener("submit", event => {

        event.preventDefault();

        const title = $("#task-name").value.trim();

        if (!title) return;

        tasks.push({

            id: newId(),

            title,

            category: $("#task-category").value,

            deadline: $("#task-deadline").value,

            duration: Math.max(
                1,
                Number($("#task-duration").value)
            ),

            priority: $("#task-priority").value,

            difficulty: $("#task-difficulty").value,

            completed: false,

            completedAt: null
        });

        invalidatePlan();
        saveData();
        renderTasks();
        renderBreakdown();

        event.target.reset();
        modal.close();
    });

    // CHECKBOX INTERACTIONS

    document.addEventListener("change", event => {

        const target = event.target;

        if (target.matches("[data-task-id]")) {

            const task = tasks.find(
                item => item.id === Number(target.dataset.taskId)
            );

            if (task) {

                task.completed = target.checked;

                task.completedAt = target.checked
                    ? new Date().toISOString()
                    : null;

                invalidatePlan();
                saveData();
                renderTasks();
                renderBreakdown();
            }
        }

        if (target.matches("[data-habit-id]")) {

            const habit = habits.find(
                item => item.id === Number(target.dataset.habitId)
            );

            if (habit) {

                habit.completed = target.checked;

                saveData();
                renderHabits();
                renderStats();
            }
        }

        if (target.matches("[data-plan-step]") && currentPlan) {

            const step = currentPlan.steps[
                Number(target.dataset.planStep)
            ];

            if (step) {

                step.completed = target.checked;

                renderPlan();
                renderBreakdown();
            }
        }
    });

    // CLICK INTERACTIONS

    document.addEventListener("click", event => {

        const deleteTask = event.target.closest("[data-delete-task]");

        if (deleteTask) {

            tasks = tasks.filter(
                task => task.id !== Number(deleteTask.dataset.deleteTask)
            );

            invalidatePlan();
            saveData();
            renderTasks();
            renderBreakdown();
        }

        const goalButton = event.target.closest("[data-goal-id]");

        if (goalButton) {

            const goal = goals.find(
                item => item.id === Number(goalButton.dataset.goalId)
            );

            if (goal) {

                goal.progress = Math.min(100, goal.progress + 10);

                saveData();
                renderGoals();
            }
        }

        const deleteHabit = event.target.closest("[data-delete-habit]");

        if (deleteHabit) {

            habits = habits.filter(
                habit => habit.id !== Number(deleteHabit.dataset.deleteHabit)
            );

            saveData();
            renderHabits();
            renderStats();
        }

        const deleteGoal = event.target.closest("[data-delete-goal]");

        if (deleteGoal) {

            goals = goals.filter(
                goal => goal.id !== Number(deleteGoal.dataset.deleteGoal)
            );

            saveData();
            renderGoals();
        }

        if (event.target.closest("#plan-add-task")) {
            openTaskModal();
        }

        if (event.target.closest("#start-plan") && currentPlan) {

            setTimerDuration(currentPlan.duration);
            showPage("focus");
            toggleTimer();
        }
    });

    // FOCUS TIMER

    let sessionDuration = 25;
    let remainingSeconds = 25 * 60;
    let timer = null;
    let endTime = null;

    function updateTimer() {

        const minutes = Math.floor(remainingSeconds / 60);
        const seconds = remainingSeconds % 60;

        const display =
            String(minutes).padStart(2, "0") +
            ":" +
            String(seconds).padStart(2, "0");

        $$(".timer-display").forEach(element => {
            element.textContent = display;
        });

        $$(".timer-start").forEach(button => {
            button.textContent = timer ? "Pause" : "Start focus";
        });
    }

    function stopTimer() {

        if (timer !== null) {
            clearInterval(timer);
        }

        timer = null;
        endTime = null;
    }

    function setTimerDuration(minutes) {

        stopTimer();

        sessionDuration = Math.max(1, Number(minutes));
        remainingSeconds = sessionDuration * 60;

        updateTimer();
    }

    function completeSession() {

        stopTimer();

        remainingSeconds = 0;

        focusMinutes += sessionDuration;

        sessions.unshift({

            duration: sessionDuration,

            date: new Date().toISOString()
        });

        saveData();
        renderStats();
        renderSessions();
        updateTimer();

        alert("Focus session complete. Great work!");
    }

    function tick() {

        remainingSeconds = Math.max(
            0,
            Math.ceil((endTime - Date.now()) / 1000)
        );

        if (remainingSeconds === 0) {
            completeSession();
        } else {
            updateTimer();
        }
    }

    function toggleTimer() {

        if (timer !== null) {

            remainingSeconds = Math.max(
                0,
                Math.ceil((endTime - Date.now()) / 1000)
            );

            if (remainingSeconds === 0) {

                completeSession();

            } else {

                stopTimer();
                updateTimer();
            }

            return;
        }

        if (remainingSeconds <= 0) {
            remainingSeconds = sessionDuration * 60;
        }

        endTime = Date.now() + remainingSeconds * 1000;

        timer = setInterval(tick, 250);

        updateTimer();
    }

    $$(".timer-start").forEach(button => {

        button.addEventListener("click", toggleTimer);
    });

    $$(".timer-reset").forEach(button => {

        button.addEventListener("click", () => {
            setTimerDuration(sessionDuration);
        });
    });

    $$("[data-minutes]").forEach(button => {

        button.addEventListener("click", () => {
            setTimerDuration(Number(button.dataset.minutes));
        });
    });

    function renderSessions() {

        $("#session-history").innerHTML = sessions.map(session => `

            <div class="task-item">

                <div class="task-info">

                    <strong>Focus session completed</strong>

                    <p>
                        ${escapeHTML(
                            new Date(session.date).toLocaleString()
                        )}
                    </p>

                </div>

                <strong>${session.duration} min</strong>

            </div>

        `).join("") || "<p>No focus sessions completed yet.</p>";
    }

    // HABIT TRACKER

    function habitHTML(habit, editable) {

        return `

            <div class="habit-item ${habit.completed ? "completed" : ""}">

                <input
                    type="checkbox"
                    data-habit-id="${habit.id}"
                    aria-label="Complete habit"
                    ${habit.completed ? "checked" : ""}
                >

                <span>${escapeHTML(habit.title)}</span>

                ${editable ? `

                    <button
                        class="delete-btn"
                        data-delete-habit="${habit.id}"
                        aria-label="Delete habit">
                        ×
                    </button>

                ` : ""}

            </div>
        `;
    }

    function renderHabits() {

        $("#habit-list").innerHTML =
            habits.map(habit => habitHTML(habit, true)).join("") ||
            "<p>No habits yet.</p>";

        $("#daily-habits").innerHTML =
            habits.map(habit => habitHTML(habit, false)).join("") ||
            "<p>No habits yet.</p>";
    }

    $("#habit-form").addEventListener("submit", event => {

        event.preventDefault();

        const input = $("#habit-name");

        if (!input.value.trim()) return;

        habits.push({

            id: newId(),

            title: input.value.trim(),

            completed: false
        });

        input.value = "";

        saveData();
        renderHabits();
        renderStats();
    });

    // PERSONAL GOALS

    function goalHTML(goal, editable) {

        return `

            <div class="goal-item">

                <h3>${escapeHTML(goal.title)}</h3>

                <div class="progress-bar">

                    <div
                        class="progress-fill"
                        style="width:${Math.min(100, Math.max(0, goal.progress))}%">
                    </div>

                </div>

                <p>${goal.progress}% completed</p>

                <button
                    data-goal-id="${goal.id}"
                    ${goal.progress >= 100 ? "disabled" : ""}>
                    ${goal.progress >= 100
                        ? "Goal achieved"
                        : "Update progress +10%"}
                </button>

                ${editable ? `

                    <button
                        data-delete-goal="${goal.id}"
                        style="margin-left:5px;">
                        Delete
                    </button>

                ` : ""}

            </div>

        `;
    }

    function renderGoals() {

        $("#goal-list").innerHTML =
            goals.map(goal => goalHTML(goal, true)).join("") ||
            "<p>No personal goals yet.</p>";

        $("#daily-goal").innerHTML =
            goals.length
                ? goalHTML(goals[0], false)
                : "<p>Add a personal goal in My Future.</p>";
    }

    $("#goal-form").addEventListener("submit", event => {

        event.preventDefault();

        const input = $("#goal-name");

        if (!input.value.trim()) return;

        goals.push({

            id: newId(),

            title: input.value.trim(),

            progress: 0
        });

        input.value = "";

        saveData();
        renderGoals();
    });

    // PRODUCTIVITY ANALYTICS

    function renderStats() {

        const completed = tasks.filter(
            task => task.completed
        ).length;

        const pending = tasks.length - completed;

        const completedHabits = habits.filter(
            habit => habit.completed
        ).length;

        const rate = tasks.length
            ? Math.round(completed / tasks.length * 100)
            : 0;

        $("#completed-count").textContent = completed;

        $("#pending-count").textContent = pending;

        $("#focus-duration").textContent = focusMinutes + " min";

        $("#completion-rate").textContent = rate + "%";

        // Current calendar week, starting Monday

        const weekStart = new Date();

        weekStart.setHours(0, 0, 0, 0);

        weekStart.setDate(
            weekStart.getDate() -
            ((weekStart.getDay() + 6) % 7)
        );

        const weeklyTasks = tasks.filter(task =>

            task.completed &&
            task.completedAt &&
            new Date(task.completedAt) >= weekStart

        ).length;

        const weeklyFocus = sessions

            .filter(session => new Date(session.date) >= weekStart)

            .reduce(
                (total, session) => total + session.duration,
                0
            );

        $("#weekly-tasks").textContent =
            weeklyTasks + " tasks completed";

        $("#weekly-focus").textContent =
            weeklyFocus + " minutes focused";

        const metrics = [

            { label: "Completed", value: completed },

            { label: "Pending", value: pending },

            { label: "Habits", value: completedHabits }
        ];

        const maximum = Math.max(
            1,
            ...metrics.map(metric => metric.value)
        );

        $("#productivity-chart").innerHTML = metrics.map(metric => `

            <div class="chart-row">

                <span class="chart-label">
                    ${metric.label}
                </span>

                <div class="chart-track">

                    <div
                        class="chart-bar"
                        style="width:${metric.value / maximum * 100}%">
                    </div>

                </div>

                <strong>${metric.value}</strong>

            </div>

        `).join("");
    }

    // INITIALIZE APPLICATION

    restoreCheckIn();

    renderTasks();

    renderBreakdown();

    renderHabits();

    renderGoals();

    renderSessions();

    renderStats();

    updateTimer();

    saveData();

});
