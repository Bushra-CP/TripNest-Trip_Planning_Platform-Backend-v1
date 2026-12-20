import PDFDocument from "pdfkit";

export interface ExportColumn {
  header: string;
  key: string;
}

export interface ExportRow {
  [key: string]: string | number | Date | null | undefined;
}

// Escape CSV values safely.
const escapeCSV = (value: unknown): string => {
  let text = value instanceof Date ? value.toISOString() : String(value ?? "");

  // Prevent spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  return `"${text.replace(/"/g, '""')}"`;
};

// Generate CSV content.
export const generateCSV = (columns: ExportColumn[], rows: ExportRow[]): string => {
  const headers = columns.map((column) => escapeCSV(column.header));

  const records = rows.map((row) => columns.map((column) => escapeCSV(row[column.key])));

  return [headers.join(","), ...records.map((record) => record.join(","))].join("\r\n");
};

// Generate PDF content.
export const generatePDF = (
  title: string,
  columns: ExportColumn[],
  rows: ExportRow[],
): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margins: {
        top: 40,
        bottom: 40,
        left: 35,
        right: 35,
      },
      bufferPages: true,
    });

    const chunks: Buffer[] = [];

    document.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
    });

    document.on("end", () => {
      resolve(Buffer.concat(chunks));
    });

    document.on("error", reject);

    const pageWidth =
      document.page.width - document.page.margins.left - document.page.margins.right;

    const startX = document.page.margins.left;

    const padding = 6;
    const headerHeight = 28;
    const fontSize = columns.length > 8 ? 6 : 8;

    const columnWidth = pageWidth / columns.length;

    let currentY = 0;

    // Draw report title
    const drawTitle = () => {
      document.font("Helvetica-Bold").fontSize(18).fillColor("#0F172A").text(title, {
        align: "center",
      });

      document.moveDown(0.5);

      document
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#64748B")
        .text(`Generated on: ${new Date().toLocaleString()}`);

      document.moveDown(1);

      currentY = document.y;
    };

    // Draw table header
    const drawHeader = () => {
      columns.forEach((column, index) => {
        const x = startX + index * columnWidth;

        document.rect(x, currentY, columnWidth, headerHeight).fillAndStroke("#E2E8F0", "#CBD5E1");

        document
          .font("Helvetica-Bold")
          .fontSize(fontSize)
          .fillColor("#0F172A")
          .text(column.header, x + padding, currentY + 8, {
            width: columnWidth - padding * 2,
            height: headerHeight - padding,
            ellipsis: true,
          });
      });

      currentY += headerHeight;
    };

    // Calculate the height required for a row.
    const calculateRowHeight = (values: string[]): number => {
      document.font("Helvetica").fontSize(fontSize);

      const heights = values.map((value) =>
        document.heightOfString(value, {
          width: columnWidth - padding * 2,
          lineGap: 2,
        }),
      );

      return Math.max(heights.reduce((max, height) => Math.max(max, height), 0) + padding * 2, 28);
    };

    // Draw table row
    const drawRow = (values: string[], rowHeight: number) => {
      values.forEach((value, index) => {
        const x = startX + index * columnWidth;

        document.rect(x, currentY, columnWidth, rowHeight).fillAndStroke("#FFFFFF", "#E2E8F0");

        document
          .font("Helvetica")
          .fontSize(fontSize)
          .fillColor("#334155")
          .text(value, x + padding, currentY + padding, {
            width: columnWidth - padding * 2,
            height: rowHeight - padding * 2,
            lineGap: 2,
            ellipsis: true,
          });
      });

      currentY += rowHeight;
    };

    // Start PDF
    drawTitle();
    drawHeader();

    rows.forEach((row) => {
      const values = columns.map((column) => {
        const value = row[column.key];

        if (value instanceof Date) {
          return value.toLocaleString();
        }

        return String(value ?? "-");
      });

      const rowHeight = calculateRowHeight(values);

      // Add a new page when there is insufficient space.
      if (currentY + rowHeight > document.page.height - document.page.margins.bottom) {
        document.addPage();

        currentY = document.page.margins.top;

        drawHeader();
      }

      drawRow(values, rowHeight);
    });

    // Add page numbers
    const range = document.bufferedPageRange();

    for (let index = range.start; index < range.start + range.count; index++) {
      document.switchToPage(index);

      document
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#64748B")
        .text(
          `Page ${index + 1} of ${range.count}`,
          document.page.margins.left,
          document.page.height - 25,
          {
            width: pageWidth,
            align: "center",
          },
        );
    }

    document.end();
  });
};
