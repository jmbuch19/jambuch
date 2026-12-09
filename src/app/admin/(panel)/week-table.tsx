import { day, type WeekRow } from "@/lib/admin-stats";
import a from "../admin.module.css";

// Week-by-week activity with running totals (Readers and Listeners pages).
export default function WeekTable({
  weeks,
  labels,
}: {
  weeks: WeekRow[];
  labels: { people: string; opened: string; finished: string };
}) {
  if (weeks.length === 0) return null;
  return (
    <section className={a.readersBook}>
      <h2 className={a.readersTitle}>
        Week by week
        <small>running totals on the right; weeks start Monday (IST)</small>
      </h2>
      <div className={a.tableWrap}>
        <table className={a.table}>
          <thead>
            <tr>
              <th>Week of</th>
              <th>New {labels.people}</th>
              <th>{labels.opened}</th>
              <th>{labels.finished}</th>
              <th>{labels.people[0].toUpperCase() + labels.people.slice(1)} so far</th>
              <th>Finished so far</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.week}>
                <td>{day(w.week)}</td>
                <td>{w.newPeople}</td>
                <td>{w.opened}</td>
                <td>{w.finished}</td>
                <td>{w.peopleSoFar}</td>
                <td>{w.finishedSoFar}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
