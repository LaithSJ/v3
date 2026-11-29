import s from "./PaymentMarks.module.css";

/** One text mark per active payment method, named as in the backend's payment_methods table (/v3/navigation). No logos. */
export default function PaymentMarks({ methods }: { methods: { id: number; name: string }[] }) {
  return (
    <>
      {methods.map((m) => (
        <span key={m.id} className={`pm ${s.mark}`}>{m.name}</span>
      ))}
    </>
  );
}
