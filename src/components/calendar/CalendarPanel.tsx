"use client";

import { X } from "lucide-react";
import { FormEvent, useState } from "react";

import { useCalendar } from "@/hooks/useCalendar";
import { useTodayISO } from "@/hooks/useToday";

export function CalendarPanel() {
  const { calendarPreview, trainingLoad, addGame, removeGame } = useCalendar();
  const today = useTodayISO();
  const [isAddingGame, setIsAddingGame] = useState(false);
  const [gameTitle, setGameTitle] = useState("");
  const [gameDate, setGameDate] = useState("");

  function closeForm() {
    setGameTitle("");
    setGameDate("");
    setIsAddingGame(false);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    addGame(gameTitle.trim() || "Game", gameDate || today);
    closeForm();
  }

  return (
    <div id="calendar" className="panel">
      <h2>Your next two weeks</h2>
      <p className="muted">
        Add your games and the plan keeps your legs fresh for them. Training load, last 7 days: {trainingLoad}
      </p>

      {isAddingGame ? (
        <form className="add-game-form" onSubmit={handleSubmit}>
          <label>
            Date
            <input type="date" required min={today} value={gameDate || today} onChange={(e) => setGameDate(e.target.value)} />
          </label>
          <label>
            Opponent (optional)
            <input value={gameTitle} onChange={(e) => setGameTitle(e.target.value)} placeholder="ex: vs Central" maxLength={60} />
          </label>
          <button type="submit">Add game</button>
          <button type="button" className="ghost" onClick={closeForm}>
            Cancel
          </button>
        </form>
      ) : (
        <button type="button" onClick={() => setIsAddingGame(true)}>
          Add a game
        </button>
      )}

      <div className="calendar-preview" style={{ marginTop: 16 }}>
        {calendarPreview.map((day) => (
          <div className={`calendar-day${day.iso === today ? " is-today" : ""}`} key={day.iso}>
            <strong>
              {day.day} {day.number}
            </strong>

            {day.events.length === 0 && <span className="calendar-rest">Rest</span>}
            {day.events.slice(0, 3).map((event) => (
              <span key={event.id} className={`event-chip ${event.type}`}>
                {event.source === "team" && <span className="event-chip-team-tag">Team</span>}
                {event.title}
                {event.source === "personal" && event.type === "game" && (
                  <button
                    type="button"
                    className="event-chip-remove"
                    onClick={() => removeGame(event.id)}
                    aria-label={`Remove ${event.title}`}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
