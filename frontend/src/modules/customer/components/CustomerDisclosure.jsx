export default function CustomerDisclosure({ id, expanded, children }) {
  return (
    <div id={id} className="coffee-customer-disclosure" data-open={expanded} inert={!expanded} aria-hidden={!expanded}>
      <div>{children}</div>
    </div>
  );
}
