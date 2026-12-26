import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { attendanceRepository, AttendanceRecord } from '../repositories/attendanceRepository';
import { trackingRepository, GeofenceEvent, LocationPoint } from '../repositories/trackingRepository';
import { employeeRepository } from '../repositories/employeeRepository';

export interface ReportFilters {
  startDate?: string;
  endDate?: string;
  wardId?: string;
  wardIds?: string[];
  departmentId?: string;
  employeeId?: string;
  subjectType?: 'SUPERVISOR' | 'EMPLOYEE' | 'ALL';
}

export class ReportService {
  /**
   * Generates official SMKC Attendance PDF Report with municipal styling.
   */
  async generateAttendancePdf(filters: ReportFilters): Promise<Buffer> {
    const records = await attendanceRepository.findHistory(filters);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 36, size: 'A4' });
      const buffers: Buffer[] = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', reject);

      // --- Header Banner ---
      doc
        .fontSize(16)
        .font('Helvetica-Bold')
        .fillColor('#0f3f6e')
        .text('SANGLI MIRAJ KUPWAD MUNICIPAL CORPORATION (SMKC)', { align: 'center' });

      doc
        .fontSize(11)
        .font('Helvetica')
        .fillColor('#444444')
        .text('Civic Innovation Forum 2026 – Field Attendance & Presence System', { align: 'center' });

      doc
        .fontSize(13)
        .font('Helvetica-Bold')
        .fillColor('#111827')
        .moveDown(0.5)
        .text(
          filters.subjectType === 'SUPERVISOR'
            ? 'OFFICIAL SUPERVISOR ATTENDANCE REPORT'
            : 'OFFICIAL MUNICIPAL ATTENDANCE REPORT',
          { align: 'center' }
        );

      doc
        .fontSize(9)
        .font('Helvetica')
        .fillColor('#6b7280')
        .text(`Generated on: ${new Date().toLocaleString()} (UTC)`, { align: 'center' });

      if (filters.startDate || filters.endDate) {
        doc.text(
          `Date Range: ${filters.startDate || 'Beginning'} to ${filters.endDate || 'Present'}`,
          { align: 'center' }
        );
      }

      doc.moveDown(1);
      doc.strokeColor('#d1d5db').lineWidth(1).moveTo(36, doc.y).lineTo(559, doc.y).stroke();
      doc.moveDown(0.8);

      // --- Summary Metrics Box ---
      const totalCount = records.length;
      const insideCount = records.filter((r) => r.check_in_status === 'INSIDE_WARD').length;
      const outsideCount = records.filter((r) => r.check_in_status === 'OUTSIDE_WARD').length;

      doc
        .fontSize(10)
        .font('Helvetica-Bold')
        .fillColor('#1f2937')
        .text(`Summary: Total Records: ${totalCount} | Inside Ward: ${insideCount} | Outside Ward: ${outsideCount}`);

      doc.moveDown(0.8);

      // --- Table Headers ---
      const startX = 36;
      let currentY = doc.y;

      doc.rect(startX, currentY, 523, 20).fill('#f3f4f6');
      doc.fillColor('#1f2937').fontSize(8).font('Helvetica-Bold');

      doc.text('Date', startX + 5, currentY + 6);
      doc.text('Code', startX + 65, currentY + 6);
      doc.text(filters.subjectType === 'SUPERVISOR' ? 'Supervisor Name' : 'Employee Name', startX + 130, currentY + 6);
      doc.text('Ward', startX + 240, currentY + 6);
      doc.text('Check-In', startX + 310, currentY + 6);
      doc.text('Status', startX + 380, currentY + 6);
      doc.text('Check-Out', startX + 440, currentY + 6);
      doc.text('Duty Mins', startX + 495, currentY + 6);

      currentY += 22;
      doc.font('Helvetica').fontSize(8);

      // --- Table Rows ---
      for (const r of records) {
        if (currentY > 750) {
          doc.addPage();
          currentY = 40;
        }

        const checkInTimeStr = r.check_in_time ? new Date(r.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-';
        const checkOutTimeStr = r.check_out_time ? new Date(r.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'ACTIVE';

        doc.fillColor('#374151');
        doc.text(r.attendance_date, startX + 5, currentY);
        doc.text(r.employee_code || '-', startX + 65, currentY);
        doc.text((r.employee_name || 'N/A').slice(0, 20), startX + 130, currentY);
        doc.text(`Ward ${r.ward_number || '-'}`, startX + 240, currentY);
        doc.text(checkInTimeStr, startX + 310, currentY);

        // Highlight outside status
        if (r.check_in_status === 'OUTSIDE_WARD') {
          doc.fillColor('#b91c1c').text('OUTSIDE', startX + 380, currentY);
        } else {
          doc.fillColor('#15803d').text('INSIDE', startX + 380, currentY);
        }

        doc.fillColor('#374151');
        doc.text(checkOutTimeStr, startX + 440, currentY);
        doc.text(r.total_duty_minutes ? `${r.total_duty_minutes}m` : '-', startX + 495, currentY);

        currentY += 18;
      }

      // Footer
      const totalPages = doc.bufferedPageRange().count;
      for (let i = 0; i < totalPages; i++) {
        doc.switchToPage(i);
        doc
          .fontSize(8)
          .fillColor('#9ca3af')
          .text(
            `SMKC GeoPresence Official System Report | Page ${i + 1} of ${totalPages}`,
            36,
            790,
            { align: 'center', width: 523 }
          );
      }

      doc.end();
    });
  }

  /**
   * Generates formatted Excel Workbook (.xlsx) with multi-sheet analytics.
   */
  async generateAttendanceExcel(filters: ReportFilters): Promise<Buffer> {
    const records = await attendanceRepository.findHistory(filters);
    const includeViolationsSheet = filters.subjectType !== 'SUPERVISOR';
    const violations = includeViolationsSheet
      ? await trackingRepository.getGeofenceEvents({
          wardId: filters.wardId,
          wardIds: filters.wardIds,
          employeeId: filters.employeeId,
        })
      : [];

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'SMKC GeoPresence Civic System';
    workbook.created = new Date();

    // Sheet 1: Attendance Log
    const attSheet = workbook.addWorksheet(
      filters.subjectType === 'SUPERVISOR' ? 'Supervisor Attendance' : 'Daily Attendance',
      {
        views: [{ state: 'frozen', ySplit: 2 }],
      }
    );

    // Title Row
    attSheet.mergeCells('A1:I1');
    const titleCell = attSheet.getCell('A1');
    titleCell.value =
      filters.subjectType === 'SUPERVISOR'
        ? 'SANGLI MIRAJ KUPWAD MUNICIPAL CORPORATION - SUPERVISOR ATTENDANCE REPORT'
        : 'SANGLI MIRAJ KUPWAD MUNICIPAL CORPORATION - FIELD ATTENDANCE REPORT';
    titleCell.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F3F6E' } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    attSheet.getRow(1).height = 28;

    // Header Row
    attSheet.getRow(2).values = [
      'Attendance Date',
      'Employee Code',
      'Employee Name',
      'Department',
      'Assigned Ward',
      'Check-In Time',
      'Check-In Status',
      'Check-Out Time',
      'Total Duty Minutes',
    ];
    attSheet.getRow(2).font = { name: 'Arial', size: 10, bold: true };
    attSheet.getRow(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } };
    attSheet.getRow(2).height = 22;

    for (const r of records) {
      attSheet.addRow([
        r.attendance_date,
        r.employee_code || '',
        r.employee_name || '',
        r.department_name || '',
        `Ward ${r.ward_number || ''}`,
        r.check_in_time,
        r.check_in_status,
        r.check_out_time || 'ACTIVE / PENDING',
        r.total_duty_minutes || 0,
      ]);
    }

    // Auto-fit column widths
    attSheet.columns = [
      { width: 16 },
      { width: 18 },
      { width: 24 },
      { width: 26 },
      { width: 16 },
      { width: 24 },
      { width: 18 },
      { width: 24 },
      { width: 18 },
    ];

    // Sheet 2: Geofence Violations (omitted for Supervisor-only reports)
    if (includeViolationsSheet) {
      const violSheet = workbook.addWorksheet('Geofence Violations');
      violSheet.mergeCells('A1:G1');
      const vTitle = violSheet.getCell('A1');
      vTitle.value = 'SMKC WARD GEOFENCE BREACH & RESOLUTION AUDIT LOG';
      vTitle.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
      vTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF991B1B' } };
      vTitle.alignment = { horizontal: 'center', vertical: 'middle' };
      violSheet.getRow(1).height = 28;

      violSheet.getRow(2).values = [
        'Event Timestamp',
        'Employee Code',
        'Employee Name',
        'Ward',
        'Event Type',
        'Resolution Status',
        'Supervisor Review Notes',
      ];
      violSheet.getRow(2).font = { name: 'Arial', size: 10, bold: true };
      violSheet.getRow(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } };

      for (const v of violations) {
        violSheet.addRow([
          v.event_timestamp,
          v.employee_code || '',
          v.employee_name || '',
          `Ward ${v.ward_number || ''}`,
          v.event_type,
          v.resolved === 1 ? 'RESOLVED / AUTHORIZED' : 'PENDING SUPERVISOR REVIEW',
          v.review_notes || 'Pending Review',
        ]);
      }

      violSheet.columns = [
        { width: 24 },
        { width: 18 },
        { width: 24 },
        { width: 14 },
        { width: 20 },
        { width: 26 },
        { width: 40 },
      ];
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  /**
   * Generates Geofence Violations PDF Report
   */
  async generateViolationsPdf(filters: ReportFilters): Promise<Buffer> {
    const events = await trackingRepository.getGeofenceEvents(filters);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 36, size: 'A4' });
      const buffers: Buffer[] = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', reject);

      doc
        .fontSize(16)
        .font('Helvetica-Bold')
        .fillColor('#991b1b')
        .text('SANGLI MIRAJ KUPWAD MUNICIPAL CORPORATION', { align: 'center' });

      doc
        .fontSize(11)
        .font('Helvetica')
        .fillColor('#444444')
        .text('Ward-Based Geofence Breach & Field Presence Audit Log', { align: 'center' });

      doc.moveDown(1);
      doc.strokeColor('#d1d5db').lineWidth(1).moveTo(36, doc.y).lineTo(559, doc.y).stroke();
      doc.moveDown(0.8);

      const startX = 36;
      let currentY = doc.y;

      doc.rect(startX, currentY, 523, 20).fill('#fee2e2');
      doc.fillColor('#991b1b').fontSize(8).font('Helvetica-Bold');

      doc.text('Timestamp', startX + 5, currentY + 6);
      doc.text('Employee', startX + 110, currentY + 6);
      doc.text('Ward', startX + 220, currentY + 6);
      doc.text('Event Type', startX + 280, currentY + 6);
      doc.text('Status', startX + 370, currentY + 6);
      doc.text('Review Notes', startX + 440, currentY + 6);

      currentY += 22;
      doc.font('Helvetica').fontSize(8);

      for (const e of events) {
        if (currentY > 750) {
          doc.addPage();
          currentY = 40;
        }

        doc.fillColor('#374151');
        doc.text(new Date(e.event_timestamp).toLocaleString(), startX + 5, currentY);
        doc.text(`${e.employee_name || ''} (${e.employee_code || ''})`.slice(0, 22), startX + 110, currentY);
        doc.text(`Ward ${e.ward_number || '-'}`, startX + 220, currentY);

        if (e.event_type === 'EXITED_WARD') {
          doc.fillColor('#b91c1c').text('EXITED WARD', startX + 280, currentY);
        } else {
          doc.fillColor('#15803d').text('RE-ENTERED', startX + 280, currentY);
        }

        doc.fillColor('#374151');
        doc.text(e.resolved === 1 ? 'RESOLVED' : 'UNRESOLVED', startX + 370, currentY);
        doc.text((e.review_notes || 'None').slice(0, 20), startX + 440, currentY);

        currentY += 18;
      }

      doc.end();
    });
  }
}

export const reportService = new ReportService();
