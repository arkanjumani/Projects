const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const START_HOUR = 5;
const END_HOUR = 23;
const STORAGE_KEY = "routineops.weeklySchedule.v1";

const CATEGORY_COLORS = {
  Focus: "#1f5eff",
  Operations: "#7c3aed",
  Wellness: "#059669",
  Personal: "#ea580c",
  Learning: "#0f766e"
};

const SAMPLE_ROUTINES = [
  {
    id: "sample-1",
    title: "Morning planning",
    day: "Monday",
    category: "Operations",
    start: "08:30",
    end: "09:00",
    location: "Desk",
    notes: "Review priorities, calendar commitments, and handoffs."
  },
  {
    id: "sample-2",
    title: "Deep work block",
    day: "Monday",
    category: "Focus",
    start: "09:30",
    end: "11:30",
    location: "Office",
    notes: "Protected focus time for the most important deliverable."
  },
  {
    id: "sample-3",
    title: "Workout and recovery",
    day: "Tuesday",
    category: "Wellness",
    start: "07:00",
    end: "08:00",
    location: "Gym",
    notes: "Strength session followed by hydration and stretching."
  },
  {
    id: "sample-4",
    title: "Team sync",
    day: "Wednesday",
    category: "Operations",
    start: "10:00",
    end: "10:45",
    location: "Conference room",
    notes: "Discuss blockers, ownership, and upcoming milestones."
  },
  {
    id: "sample-5",
    title: "Learning review",
    day: "Thursday",
    category: "Learning",
    start: "16:00",
    end: "17:00",
    location: "Remote",
    notes: "Read, summarize, and capture next experiments."
  },
  {
    id: "sample-6",
    title: "Weekly reset",
    day: "Friday",
    category: "Personal",
    start: "15:30",
    end: "16:30",
    location: "Home office",
    notes: "Close loops, clear workspace, and prepare Monday notes."
  },
  {
    id: "sample-7",
    title: "Family breakfast",
    day: "Saturday",
    category: "Personal",
    start: "09:00",
    end: "10:00",
    location: "Kitchen",
    notes: "Unstructured time before weekend commitments."
  }
];

const elements = {};
let routines = [];

document.addEventListener("DOMContentLoaded", () => {
  cacheElements();
  routines = loadRoutines();
  bindEvents();
  renderPlanner();
});

function cacheElements() {
  elements.calendarGrid = document.getElementById("calendarGrid");
  elements.form = document.getElementById("routineForm");
  elements.formHeading = document.getElementById("formHeading");
  elements.formMessage = document.getElementById("formMessage");
  elements.routineId = document.getElementById("routineId");
  elements.title = document.getElementById("routineTitle");
  elements.day = document.getElementById("routineDay");
  elements.category = document.getElementById("routineCategory");
  elements.start = document.getElementById("routineStart");
  elements.end = document.getElementById("routineEnd");
  elements.location = document.getElementById("routineLocation");
  elements.notes = document.getElementById("routineNotes");
  elements.clearFormButton = document.getElementById("clearFormButton");
  elements.focusTitleButton = document.getElementById("focusTitleButton");
  elements.resetScheduleButton = document.getElementById("resetScheduleButton");
  elements.plannedHours = document.getElementById("plannedHours");
  elements.routineCount = document.getElementById("routineCount");
  elements.wellnessCount = document.getElementById("wellnessCount");
  elements.nextRoutine = document.getElementById("nextRoutine");
  elements.nextRoutineMeta = document.getElementById("nextRoutineMeta");
}

function bindEvents() {
  elements.form.addEventListener("submit", handleRoutineSubmit);
  elements.clearFormButton.addEventListener("click", clearForm);
  elements.focusTitleButton.addEventListener("click", () => elements.title.focus());
  elements.resetScheduleButton.addEventListener("click", resetSchedule);
}

function loadRoutines() {
  const savedRoutines = localStorage.getItem(STORAGE_KEY);
  if (!savedRoutines) {
    return structuredClone(SAMPLE_ROUTINES);
  }

  try {
    const parsedRoutines = JSON.parse(savedRoutines);
    if (Array.isArray(parsedRoutines)) {
      return parsedRoutines.filter(isRoutineRecord);
    }
  } catch (error) {
    console.warn("Unable to parse saved routines.", error);
  }

  return structuredClone(SAMPLE_ROUTINES);
}

function isRoutineRecord(routine) {
  return routine &&
    typeof routine.id === "string" &&
    typeof routine.title === "string" &&
    DAYS.includes(routine.day) &&
    typeof routine.start === "string" &&
    typeof routine.end === "string";
}

function saveRoutines() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(routines));
}

function handleRoutineSubmit(event) {
  event.preventDefault();

  const routine = getFormRoutine();
  const validationMessage = validateRoutine(routine);
  if (validationMessage) {
    showFormMessage(validationMessage, "error");
    return;
  }

  if (routine.id) {
    routines = routines.map((currentRoutine) => currentRoutine.id === routine.id ? routine : currentRoutine);
    showFormMessage("Routine updated.", "success");
  } else {
    routines.push({ ...routine, id: createId() });
    showFormMessage("Routine added to the week.", "success");
  }

  saveRoutines();
  clearForm(false);
  renderPlanner();
}

function getFormRoutine() {
  return {
    id: elements.routineId.value,
    title: elements.title.value.trim(),
    day: elements.day.value,
    category: elements.category.value,
    start: elements.start.value,
    end: elements.end.value,
    location: elements.location.value.trim(),
    notes: elements.notes.value.trim()
  };
}

function validateRoutine(routine) {
  if (!routine.title) {
    return "Add a clear routine title.";
  }

  if (!DAYS.includes(routine.day)) {
    return "Choose a valid day.";
  }

  if (toMinutes(routine.start) >= toMinutes(routine.end)) {
    return "End time must be after the start time.";
  }

  if (toMinutes(routine.start) < START_HOUR * 60 || toMinutes(routine.end) > END_HOUR * 60) {
    return `Schedule routines between ${formatHour(START_HOUR)} and ${formatHour(END_HOUR)}.`;
  }

  return "";
}

function clearForm(clearMessage = true) {
  elements.form.reset();
  elements.routineId.value = "";
  elements.start.value = "09:00";
  elements.end.value = "10:00";
  elements.formHeading.textContent = "Add a routine";

  if (clearMessage) {
    showFormMessage("", "");
  }
}

function showFormMessage(message, type) {
  elements.formMessage.textContent = message;
  elements.formMessage.className = `form-message ${type}`.trim();
}

function resetSchedule() {
  routines = structuredClone(SAMPLE_ROUTINES);
  saveRoutines();
  clearForm();
  renderPlanner();
  showFormMessage("Sample week restored.", "success");
}

function renderPlanner() {
  renderMetrics();
  renderCalendar();
}

function renderMetrics() {
  const totalMinutes = routines.reduce((sum, routine) => sum + getDuration(routine), 0);
  const wellnessCount = routines.filter((routine) => routine.category === "Wellness").length;
  const nextRoutine = getNextRoutine();

  elements.plannedHours.textContent = formatDuration(totalMinutes);
  elements.routineCount.textContent = routines.length;
  elements.wellnessCount.textContent = wellnessCount;

  if (nextRoutine) {
    elements.nextRoutine.textContent = nextRoutine.title;
    elements.nextRoutineMeta.textContent = `${nextRoutine.day}, ${formatTime(nextRoutine.start)} - ${formatTime(nextRoutine.end)}`;
  } else {
    elements.nextRoutine.textContent = "--";
    elements.nextRoutineMeta.textContent = "No routines scheduled";
  }
}

function getNextRoutine() {
  if (routines.length === 0) {
    return null;
  }

  const now = new Date();
  const currentDayIndex = (now.getDay() + 6) % 7;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  return [...routines]
    .sort((first, second) => {
      const firstOffset = getWeekOffset(first, currentDayIndex, currentMinutes);
      const secondOffset = getWeekOffset(second, currentDayIndex, currentMinutes);
      return firstOffset - secondOffset;
    })[0];
}

function getWeekOffset(routine, currentDayIndex, currentMinutes) {
  const routineDayIndex = DAYS.indexOf(routine.day);
  const routineMinutes = toMinutes(routine.start);
  let dayOffset = routineDayIndex - currentDayIndex;

  if (dayOffset < 0 || (dayOffset === 0 && routineMinutes < currentMinutes)) {
    dayOffset += 7;
  }

  return dayOffset * 24 * 60 + routineMinutes;
}

function renderCalendar() {
  elements.calendarGrid.innerHTML = "";
  elements.calendarGrid.appendChild(createElement("div", "calendar-corner"));

  DAYS.forEach((day) => {
    const dayTotal = routines
      .filter((routine) => routine.day === day)
      .reduce((sum, routine) => sum + getDuration(routine), 0);
    const header = createElement("div", "day-header");
    header.innerHTML = `<strong>${day}</strong><span>${formatDuration(dayTotal)} planned</span>`;
    elements.calendarGrid.appendChild(header);
  });

  for (let hour = START_HOUR; hour < END_HOUR; hour += 1) {
    const timeCell = createElement("div", "time-cell", formatHour(hour));
    elements.calendarGrid.appendChild(timeCell);

    DAYS.forEach((day) => {
      if (hour !== START_HOUR) {
        return;
      }

      const column = createDayColumn(day);
      elements.calendarGrid.appendChild(column);
    });
  }
}

function createDayColumn(day) {
  const column = createElement("div", "day-column");
  column.dataset.day = day;
  column.addEventListener("dblclick", () => {
    elements.day.value = day;
    elements.title.focus();
  });

  routines
    .filter((routine) => routine.day === day)
    .sort((first, second) => toMinutes(first.start) - toMinutes(second.start))
    .forEach((routine) => column.appendChild(createRoutineBlock(routine)));

  return column;
}

function createRoutineBlock(routine) {
  const duration = getDuration(routine);
  const block = createElement("button", "routine-block");
  const top = (toMinutes(routine.start) - START_HOUR * 60) / 60 * 78;
  const height = Math.max(duration / 60 * 78 - 8, 42);
  const accent = CATEGORY_COLORS[routine.category] || CATEGORY_COLORS.Focus;

  block.type = "button";
  block.style.setProperty("--top", `${top + 4}px`);
  block.style.setProperty("--height", `${height}px`);
  block.style.setProperty("--accent", accent);
  block.setAttribute("aria-label", `Edit ${routine.title}`);
  block.innerHTML = `
    <strong>${escapeHtml(routine.title)}</strong>
    <span>${formatTime(routine.start)} - ${formatTime(routine.end)}${routine.location ? ` | ${escapeHtml(routine.location)}` : ""}</span>
    <em>${escapeHtml(routine.category)}</em>
  `;
  block.addEventListener("click", () => editRoutine(routine.id));

  const deleteButton = createElement("span", "delete-routine", "x");
  deleteButton.setAttribute("role", "button");
  deleteButton.setAttribute("aria-label", `Delete ${routine.title}`);
  deleteButton.addEventListener("click", (event) => {
    event.stopPropagation();
    deleteRoutine(routine.id);
  });
  block.appendChild(deleteButton);

  return block;
}

function editRoutine(routineId) {
  const routine = routines.find((currentRoutine) => currentRoutine.id === routineId);
  if (!routine) {
    return;
  }

  elements.routineId.value = routine.id;
  elements.title.value = routine.title;
  elements.day.value = routine.day;
  elements.category.value = routine.category;
  elements.start.value = routine.start;
  elements.end.value = routine.end;
  elements.location.value = routine.location || "";
  elements.notes.value = routine.notes || "";
  elements.formHeading.textContent = "Edit routine";
  showFormMessage("Editing selected routine.", "");
  elements.title.focus();
}

function deleteRoutine(routineId) {
  routines = routines.filter((routine) => routine.id !== routineId);
  saveRoutines();

  if (elements.routineId.value === routineId) {
    clearForm();
  }

  renderPlanner();
  showFormMessage("Routine removed.", "success");
}

function createElement(tagName, className, textContent = "") {
  const element = document.createElement(tagName);
  if (className) {
    element.className = className;
  }
  if (textContent) {
    element.textContent = textContent;
  }
  return element;
}

function createId() {
  if (window.crypto && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `routine-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

function getDuration(routine) {
  return toMinutes(routine.end) - toMinutes(routine.start);
}

function toMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatHour(hour) {
  return formatTime(`${String(hour).padStart(2, "0")}:00`);
}

function formatTime(time) {
  const [hours, minutes] = time.split(":").map(Number);
  const suffix = hours >= 12 ? "PM" : "AM";
  const normalizedHours = hours % 12 || 12;
  return `${normalizedHours}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours === 0) {
    return `${remainingMinutes}m`;
  }

  if (remainingMinutes === 0) {
    return `${hours}h`;
  }

  return `${hours}h ${remainingMinutes}m`;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };

    return entities[character];
  });
}
