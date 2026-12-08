import './loadingState.css';
import { CoffeePageLoading } from './CoffeePour';

export default function LoadingState({ message = 'Đang tải dữ liệu…', variant = 'rows', tone = 'coffee', className = '' }) {
  if (variant === 'workspace' || variant === 'page') {
    return <CoffeePageLoading message={message} contained={variant === 'workspace'} className={className} />;
  }
  return (
    <div className={`loading-state ${className}`} data-tone={tone} data-variant={variant} role="status">
      <span className="loading-state-label">
        <span className="loading-state-indicator" aria-hidden="true" />
        {message}
      </span>
      {variant !== 'inline' && (
        <div className="loading-state-placeholders" aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <div className="loading-state-placeholder" key={index}>
              <span className="loading-state-shape" />
              <span className="loading-state-lines"><i /><i /></span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
