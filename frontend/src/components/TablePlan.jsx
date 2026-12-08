import './tablePlan.css';

export default function TablePlan({ large = false, className = '' }) {
  return (
    <span className={`table-plan${large ? ' table-plan--large' : ''} ${className}`} aria-hidden="true">
      <i /><i /><i /><i /><b />
    </span>
  );
}
