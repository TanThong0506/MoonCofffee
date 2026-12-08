import { STORE_NAME } from '../config/storeBrand';

function CoffeePour() {
  return (
    <span className="coffee-pour" aria-hidden="true">
      <span className="coffee-pour-stream" />
      <span className="coffee-pour-steam"><i /><i /><i /></span>
      <span className="coffee-pour-handle" />
      <span className="coffee-pour-cup" />
      <span className="coffee-pour-surface" />
    </span>
  );
}

export function CoffeePageLoading({ message = `Đang mở ${STORE_NAME}…`, fullscreen = false, contained = false, className = '' }) {
  return (
    <div className={`app-startup ${fullscreen ? '' : 'coffee-page-loading'} ${className}`}
      data-size={contained ? 'section' : undefined} role="status">
      <CoffeePour />
      <span>{message}</span>
    </div>
  );
}
