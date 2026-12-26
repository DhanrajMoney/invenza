'use strict';

window.PDFExport = {
  exportReport() {
    const JsPDF = window.jspdf && window.jspdf.jsPDF;
    if (!JsPDF) {
      Toast.error('The PDF generator could not be loaded. Please refresh and try again.', 'Export Failed');
      return;
    }

    try {
      const doc = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 14;
      const contentWidth = pageWidth - margin * 2;
      const title = document.querySelector('main .page-title')?.textContent.trim() || 'Report';
      const subtitle = document.querySelector('main .page-subtitle')?.textContent.trim() || '';
      let y = 16;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(34, 181, 115);
      doc.text(title, margin, y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 110, 120);
      doc.text(`Generated: ${new Date().toLocaleDateString()}`, pageWidth - margin, y, { align: 'right' });
      if (subtitle) doc.text(doc.splitTextToSize(subtitle, contentWidth - 5), margin, y + 6);
      y += subtitle ? 13 : 7;

      const kpiGrid = document.querySelector('main .grid');
      const kpiCards = kpiGrid ? Array.from(kpiGrid.querySelectorAll(':scope > .card')) : [];
      if (kpiCards.length) {
        const gap = 3;
        const cardWidth = (contentWidth - gap * (kpiCards.length - 1)) / kpiCards.length;
        kpiCards.forEach((card, index) => {
          const x = margin + index * (cardWidth + gap);
          const label = card.querySelector('.text-\\[11px\\]')?.textContent.trim() || '';
          const value = card.querySelector('.text-\\[26px\\]')?.textContent.trim().replace(/\s+/g, ' ') || '';
          doc.setFillColor(246, 248, 250);
          doc.roundedRect(x, y, cardWidth, 19, 2, 2, 'F');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7);
          doc.setTextColor(100, 110, 120);
          doc.text(doc.splitTextToSize(label, cardWidth - 6), x + 3, y + 5);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(11);
          doc.setTextColor(23, 33, 43);
          doc.text(doc.splitTextToSize(value, cardWidth - 6), x + 3, y + 14);
        });
        y += 24;
      }

      const charts = Array.from(document.querySelectorAll('main canvas'));
      if (charts.length) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(23, 33, 43);
        doc.text('Charts', margin, y + 3);
        y += 7;

        const columns = charts.length === 1 ? 1 : 2;
        const gap = 5;
        const boxWidth = (contentWidth - gap * (columns - 1)) / columns;
        const boxHeight = charts.length === 1 ? 76 : 58;
        const maxImageHeight = charts.length === 1 ? 64 : 47;
        charts.forEach((canvas, index) => {
          if (index > 0 && index % columns === 0) y += boxHeight + 3;
          const x = margin + (index % columns) * (boxWidth + gap);
          const chartTitle = canvas.closest('.card')?.querySelector('h3')?.textContent.trim() || `Chart ${index + 1}`;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(80, 90, 100);
          doc.text(chartTitle, x, y);

          const aspectRatio = canvas.width / Math.max(canvas.height, 1);
          const imageHeight = Math.min(maxImageHeight, (boxWidth - 4) / aspectRatio);
          const imageWidth = imageHeight * aspectRatio;
          doc.addImage(
            canvas.toDataURL('image/png'),
            'PNG',
            x + (boxWidth - imageWidth) / 2,
            y + 3,
            imageWidth,
            imageHeight
          );
          const legend = canvas.closest('.card')?.querySelector('.border-t')?.innerText.trim().replace(/\s+/g, ' ');
          if (legend) {
            doc.setFontSize(6);
            doc.text(doc.splitTextToSize(legend, boxWidth - 4), x + boxWidth / 2, y + boxHeight - 2, { align: 'center' });
          }
        });
        y += boxHeight + 3;
      }

      const table = document.querySelector('main .data-table');
      if (table) {
        const headers = Array.from(table.querySelectorAll('thead th'));
        const rows = Array.from(table.querySelectorAll('tbody tr'));
        const columnCount = headers.length;
        if (columnCount) {
          const tableTitle = table.closest('.card')?.querySelector('h3')?.textContent.trim() || 'Report Details';
          const weights = headers.map((_, index) => index === 0 && columnCount > 4 ? 1.8 : 1);
          const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
          const widths = weights.map(weight => contentWidth * weight / weightTotal);

          const drawTableHeader = () => {
            doc.setFillColor(246, 248, 250);
            doc.rect(margin, y - 4, contentWidth, 8, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7);
            doc.setTextColor(80, 90, 100);
            let x = margin;
            let headerHeight = 8;
            headers.forEach((header, index) => {
              const label = doc.splitTextToSize(header.innerText.trim(), widths[index] - 3);
              const align = header.classList.contains('text-right') ? 'right' : 'left';
              const textX = align === 'right' ? x + widths[index] - 1.5 : x + 1.5;
              doc.text(label, textX, y, { align });
              headerHeight = Math.max(headerHeight, label.length * 3.2 + 2);
              x += widths[index];
            });
            y += headerHeight;
          };

          const drawContinuation = () => {
            doc.addPage();
            y = 14;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(11);
            doc.setTextColor(34, 181, 115);
            doc.text(`${title} (continued)`, margin, y);
            y += 9;
            drawTableHeader();
          };

          y += 2;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(10);
          doc.setTextColor(23, 33, 43);
          doc.text(tableTitle, margin, y);
          y += 6;
          drawTableHeader();

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7);
          doc.setTextColor(45, 55, 65);
          rows.forEach((row) => {
            const cells = Array.from(row.querySelectorAll('td'));
            if (cells.length === 1 && cells[0].colSpan > 1) {
              const lines = doc.splitTextToSize(cells[0].innerText.trim(), contentWidth - 4);
              const rowHeight = Math.max(7, lines.length * 3.5 + 2);
              if (y + rowHeight > pageHeight - margin) drawContinuation();
              doc.setFillColor(248, 249, 250);
              doc.rect(margin, y - 4, contentWidth, rowHeight, 'F');
              doc.setFont('helvetica', 'bold');
              doc.text(lines, margin + 2, y);
              doc.setFont('helvetica', 'normal');
              y += rowHeight;
              return;
            }

            const cellLines = headers.map((_, index) => {
              const text = cells[index]?.innerText.trim().replace(/\s+/g, ' ') || '';
              return doc.splitTextToSize(text, widths[index] - 3);
            });
            const rowHeight = Math.max(7, ...cellLines.map(lines => lines.length * 3.3 + 2));
            if (y + rowHeight > pageHeight - margin) drawContinuation();

            let x = margin;
            cellLines.forEach((lines, index) => {
              const align = headers[index].classList.contains('text-right') ? 'right' : 'left';
              const textX = align === 'right' ? x + widths[index] - 1.5 : x + 1.5;
              doc.text(lines, textX, y, { align });
              x += widths[index];
            });
            y += rowHeight;
            doc.setDrawColor(235, 238, 241);
            doc.line(margin, y - 2, pageWidth - margin, y - 2);
          });
        }
      }

      const fileName = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.pdf`;
      doc.save(fileName);
      Toast.success(`${title} downloaded.`, 'PDF Exported');
    } catch (error) {
      console.error('Unable to export report PDF:', error);
      Toast.error(`Unable to generate the PDF: ${error.message}`, 'Export Failed');
    }
  },

  exportPurchaseOrder(source) {
    const JsPDF = window.jspdf && window.jspdf.jsPDF;
    if (!JsPDF) {
      Toast.error('The PDF generator could not be loaded. Please refresh and try again.', 'Export Failed');
      return;
    }

    try {
      const row = source.closest('tr');
      const table = row?.closest('table');
      if (!row || !table) throw new Error('Purchase order row could not be found.');

      const headers = Array.from(table.querySelectorAll('thead th')).slice(1, -1);
      const values = Array.from(row.querySelectorAll('td')).slice(1, -1);
      if (!headers.length || headers.length !== values.length) throw new Error('Purchase order details are incomplete.');

      const doc = new JsPDF({ unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 18;
      const contentWidth = pageWidth - margin * 2;
      const purchaseNumber = values[0].innerText.trim() || 'Purchase Order';
      const columns = 2;
      const gap = 8;
      const cardWidth = (contentWidth - gap) / columns;
      let y = 20;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.setTextColor(34, 181, 115);
      doc.text('Purchase Order', margin, y);
      doc.setFontSize(12);
      doc.setTextColor(23, 33, 43);
      doc.text(purchaseNumber, pageWidth - margin, y, { align: 'right' });
      y += 8;
      doc.setDrawColor(220, 225, 230);
      doc.line(margin, y, pageWidth - margin, y);
      y += 10;

      headers.slice(1).forEach((header, index) => {
        const itemIndex = index + 1;
        const x = margin + (index % columns) * (cardWidth + gap);
        if (index > 0 && index % columns === 0) y += 21;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 110, 120);
        doc.text(header.innerText.trim(), x, y);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(23, 33, 43);
        const value = values[itemIndex].innerText.trim().replace(/\s+/g, ' ') || '—';
        doc.text(doc.splitTextToSize(value, cardWidth - 4), x, y + 6);
      });

      const fileName = `purchase-order-${purchaseNumber.replace(/[^a-z0-9-]+/gi, '-')}.pdf`;
      doc.save(fileName);
      Toast.success(`${purchaseNumber} downloaded.`, 'PDF Exported');
    } catch (error) {
      console.error('Unable to export purchase order PDF:', error);
      Toast.error(`Unable to generate the PDF: ${error.message}`, 'Export Failed');
    }
  },
};
