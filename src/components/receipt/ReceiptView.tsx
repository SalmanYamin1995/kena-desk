import { STORE } from "@/lib/config";
import { taka } from "@/lib/money";
import { lineAmounts } from "@/lib/pricing";
import type { Sale } from "@/lib/types";
import { Barcode } from "./Barcode";

const Row = ({ label, value, strong = false, indent = false }: { label: string; value: string; strong?: boolean; indent?: boolean }) => (
  <div className={`flex justify-between gap-2 ${strong ? "text-base font-bold" : ""} ${indent ? "pl-3" : ""}`}>
    <span>{label}</span>
    <span>{value}</span>
  </div>
);

const Rule = () => <hr className="my-2 border-t border-dashed border-black" />;

/** 80 mm paper has a 72 mm printable width. */
export function ReceiptView({ sale }: { sale: Sale }) {
  const vat = new Map<number, { taxable: number; tax: number }>();
  for (const line of sale.lines) {
    const a = lineAmounts(line);
    const row = vat.get(line.vatRate) ?? { taxable: 0, tax: 0 };
    vat.set(line.vatRate, { taxable: row.taxable + a.gross - a.discount, tax: row.tax + a.tax });
  }
  const { totals, tender } = sale;

  return (
    <div className="num w-[80mm] bg-white px-[4mm] py-[5mm] text-[11px] leading-[1.45] text-black">
      <div className="text-center">
        <p className="font-sans text-base font-bold">{STORE.name}</p>
        <p>{STORE.address}</p>
        <p>Phone {STORE.phone}</p>
        <p>BIN {STORE.bin}</p>
      </div>
      {sale.refundedAt && <p className="my-2 border-2 border-black py-1 text-center text-sm font-bold">REFUNDED</p>}
      <Rule />
      <Row label="Invoice" value={sale.invoice} />
      <Row label="Date" value={new Date(sale.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} />
      <Row label="Cashier" value={sale.cashier} />
      <Row label="Customer" value={sale.customer} />
      {sale.phone && <Row label="Phone" value={sale.phone} />}
      <Rule />
      {sale.lines.map((line) => {
        const a = lineAmounts(line);
        return (
          <div key={line.productId} className="mb-1">
            <p>{line.name}</p>
            <Row indent label={`${line.qty} × ${taka(line.unitPrice)}`} value={taka(a.gross)} />
            {a.discount > 0 && <Row indent label="Discount" value={taka(-a.discount)} />}
          </div>
        );
      })}
      <Rule />
      <Row label="Subtotal" value={taka(totals.subtotal)} />
      {totals.discount > 0 && <Row label="Discount" value={taka(-totals.discount)} />}
      <Row label="VAT" value={taka(totals.tax)} />
      {totals.rounding !== 0 && <Row label="Rounding" value={taka(totals.rounding)} />}
      <Row label="TOTAL" value={taka(totals.total)} strong />
      <Rule />
      {tender.cash > 0 && <Row label="Cash" value={taka(tender.cash)} />}
      {tender.card > 0 && <Row label={`Card ${sale.cardRef}`.trim()} value={taka(tender.card)} />}
      {tender.mfs > 0 && <Row label={`${sale.mfsProvider} ${sale.mfsRef}`.trim()} value={taka(tender.mfs)} />}
      <Row label="Change" value={taka(sale.change)} />
      <Rule />
      <table className="w-full text-right">
        <thead>
          <tr>
            <th className="text-left font-semibold">VAT rate</th>
            <th className="font-semibold">Net</th>
            <th className="font-semibold">VAT</th>
          </tr>
        </thead>
        <tbody>
          {[...vat].sort(([a], [b]) => a - b).map(([rate, v]) => (
            <tr key={rate}>
              <td className="text-left">{rate}%</td>
              <td>{taka(v.taxable)}</td>
              <td>{taka(v.tax)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Rule />
      <Barcode value={sale.invoice} />
      <p className="text-center">{sale.invoice}</p>
      <p className="mt-2 text-center">{STORE.footer}</p>
    </div>
  );
}
