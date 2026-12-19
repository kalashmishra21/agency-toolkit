export function Feedback({
  error,
  loading,
  retry,
}: {
  error?: string;
  loading?: boolean;
  retry?: () => void;
}) {
  if (error)
    return (
      <div role="alert" className="my-3 rounded-lg bg-red-50 p-3 text-red-800">
        {error}{" "}
        {retry && (
          <button type="button" className="secondary ml-2" onClick={retry}>
            Retry
          </button>
        )}
      </div>
    );
  if (loading)
    return (
      <p role="status" className="py-6 text-slate-500">
        Loading…
      </p>
    );
  return null;
}
