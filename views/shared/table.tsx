import { cn } from "cn";
import type { ReactNode } from "react";
import { InstrumentSection } from "@/components/card/components/instrument-module";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/table/components/table";

/**
 * `wrap` lets long text break onto more lines; `optional` columns drop out
 * below ~420 px so a 360 px chat column never scrolls sideways.
 */
export type Column = { label: string; numeric?: boolean; wrap?: boolean; optional?: boolean };

export function DataTable({
  title,
  readout,
  columns,
  rows,
  footer,
}: {
  title: string;
  readout?: ReactNode;
  columns: Column[];
  rows: { key: string; cells: ReactNode[] }[];
  footer?: ReactNode;
}) {
  const cellClass = (column: Column | undefined) =>
    cn(
      column?.optional && "hidden @min-[26rem]/instrument:table-cell",
      column?.numeric && "text-right whitespace-nowrap",
    );
  return (
    <InstrumentSection eyebrow={title} readout={readout} className="px-1">
      <Table className="table-auto">
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead
                key={column.label}
                scope="col"
                className={cn("h-9 px-3 text-xs first:pl-4 last:pr-4", cellClass(column))}
              >
                {column.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.key}>
              {row.cells.map((cell, index) => (
                <TableCell
                  key={columns[index]?.label ?? index}
                  className={cn(
                    "h-11 px-3 first:pl-4 last:pr-4",
                    cellClass(columns[index]),
                    columns[index]?.numeric && "text-muted-foreground",
                    columns[index]?.wrap && "py-2.5 whitespace-normal [overflow-wrap:anywhere]",
                  )}
                >
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {footer ? <p className="text-muted-foreground mt-2 px-1 text-xs">{footer}</p> : null}
    </InstrumentSection>
  );
}
