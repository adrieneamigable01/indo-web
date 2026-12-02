let borrowerId =
    new URLSearchParams(
        window.location.search
    ).get('id');

let cacheKey = "borrower_list";
let isFetching = false;
var borrowerList = [];
borrowerView = {

    loans:[],
    salary:[],
    loanProducts:[],
    settlements:[],
    payments :[],
    allPayments :[],
    bonusCollections :[],
    settlemenDetailsData :[],
    settlementDeficit :[],
    settlementLoanInfo :[],
    incentives :[],
    borowerDetails:null,
    borrowers:null,
    init:()=>{


         $("#btnEditBorrower").attr(
            "href",
            `${baseurl}edit/borrower?id=${borrowerId}`
        );


        let cached = localStorage.getItem(cacheKey);

        if (cached) {
            try {
                const decompressed = LZString.decompressFromUTF16(cached);

                if (!decompressed) {
                    throw new Error("Unable to decompress cache");
                }

                const parsed = JSON.parse(decompressed);

                if (!Array.isArray(parsed)) {
                    throw new Error("Invalid borrower cache format");
                }

                borrowerList = parsed;

                borrowerView.funx.fillBorrowerDropdown(borrowerList);
                borrowerView.funx.fetchProducts();
                borrowerView.funx.fetchBorowers();
                borrowerView.funx.fillYears();

            } catch (e) {
                console.warn("Borrower cache corrupted. Removing cache.", e);

                localStorage.removeItem(cacheKey);

                // Reset
                borrowerList = [];

                // Fetch fresh data
                borrowerView.funx.fetchBorowers();
                borrowerView.funx.fetchProducts();
                borrowerView.funx.fillYears();
               
            }
        }


        borrowerView.funx.getBorrower();

        borrowerView.funx.getLoans();
        borrowerView.funx.getPaymentReport();
        borrowerView.funx.loadYears();
        borrowerView.funx.generateIncentiveReport();
        borrowerView.funx.fetchBorrower();
         borrowerView.funx.bindEvents();
         borrowerView.funx.loadBorrowerNotes();

        
    },

    funx:{
        loadYears: function () {
            const currentYear = new Date().getFullYear();
            let html = '';
            for (let year = currentYear; year >= currentYear - 5; year--) {
                html += `<option value="${year}">${year}</option>`;
            }
            $("#reportYear").html(html);
            $("#reportYear").val(currentYear);
        },
        generateIncentiveReport: function () {
            const year = $("#reportYear").val();
            const incentiveTypeId = $("#reportIncentiveType").val();

            if (!year) {
                Swal.fire("Warning", "Please select a year.", "warning");
                return;
            }

            // Show loading
            $("#incentiveReportContainer").hide();
            $("#incentiveReportEmpty").hide();
            $("#incentiveReportSummary").hide();
            $("#incentiveReportLoading").show();

            jsAddon.display.ajaxRequest({
                url: borrowerIncentiveReportApi,
                type: "GET",
                payload: {
                    borrower_id: borrowerId,
                    year: year,
                    incentive_type_id: incentiveTypeId
                },
                dataType: "json"
            }).then(function (response) {
                $("#incentiveReportLoading").hide();

                if (response.isError) {
                    Swal.fire("Error", response.message, "error");
                    $("#incentiveReportEmpty").show();
                    return;
                }

                borrowerView.funx.renderIncentiveReport(response.data);

            }).catch(function (error) {
                console.error("Report Error:", error);
                $("#incentiveReportLoading").hide();
                Swal.fire("Error", "Failed to generate report.", "error");
                $("#incentiveReportEmpty").show();
            });
        },
                
        
        
        showAddBorrowerNote: (defaultStatus = "normal") => {

            let existingNote = null;
            let reviewNoteLoaded = false;
            let reviewNoteLoading = false;

            const loadExistingReviewNote = () => {

                if (reviewNoteLoaded || reviewNoteLoading) {
                    return;
                }

                reviewNoteLoading = true;

                const confirmButton = Swal.getConfirmButton();

                if (confirmButton) {
                    confirmButton.disabled = true;
                }

                jsAddon.display.ajaxRequest({

                    url: borrowerNotesApi,
                    type: "GET",

                    payload: {
                        borrower_id: borrowerId,
                        search: ""
                    },

                    dataType: "json"

                }).then((response) => {

                    if (response.isError) {
                        throw new Error(response.message || "Unable to load review notes.");
                    }

                    const reviewNotes = response.review_notes || [];

                    // Get the latest existing review note
                    existingNote = reviewNotes.length > 0
                        ? reviewNotes[0]
                        : null;

                    reviewNoteLoaded = true;

                    // Populate textarea if an existing review note is found
                    if (existingNote) {

                        $("#borrowerNote").val(existingNote.note || "");

                        Swal.getTitle().textContent = "Update Borrower Review Note";

                        Swal.getConfirmButton().innerHTML =
                            '<i class="bi bi-pencil-square me-1"></i> Update Note';

                    } else {

                        Swal.getTitle().textContent = "Add Borrower Review Note";

                        Swal.getConfirmButton().innerHTML =
                            '<i class="bi bi-save me-1"></i> Save Note';

                    }

                }).catch((error) => {

                    console.error("Load Review Note Error:", error);

                    Swal.showValidationMessage(
                        error.message || "Unable to retrieve existing review note."
                    );

                    reviewNoteLoaded = false;

                }).finally(() => {

                    reviewNoteLoading = false;

                    if (confirmButton) {
                        confirmButton.disabled = false;
                    }

                });

            };


            Swal.fire({

                title: "Add Borrower Note",

                html: `
                    <div class="text-start">

                        <div class="mb-3">

                            <label class="form-label fw-semibold">
                                Note Type
                            </label>

                            <select id="borrowerNoteStatus" class="form-select">

                                <option value="normal">
                                    Normal Note
                                </option>

                                <option value="borrower_review">
                                    For Review
                                </option>

                            </select>

                        </div>

                        <div class="mb-3">

                            <label class="form-label fw-semibold">
                                Note Details
                            </label>

                            <textarea
                                id="borrowerNote"
                                class="form-control"
                                rows="7"
                                maxlength="5000"
                                placeholder="Enter borrower note..."
                                style="resize:vertical;"></textarea>

                            <small class="text-muted">
                                Maximum 5,000 characters.
                            </small>

                        </div>

                    </div>
                `,

                showCancelButton: true,

                confirmButtonText: "Save Note",

                cancelButtonText: "Cancel",

                confirmButtonColor: "#198754",

                width: "550px",

                didOpen: () => {

                    $("#borrowerNoteStatus").val(defaultStatus);

                    // Check existing review note whenever dropdown changes
                    $("#borrowerNoteStatus")
                        .off("change.reviewNote")
                        .on("change.reviewNote", function () {

                            const status = $(this).val();

                            if (status === "borrower_review") {

                                loadExistingReviewNote();

                            } else {

                                existingNote = null;

                                reviewNoteLoaded = false;

                                Swal.getTitle().textContent = "Add Borrower Note";

                                Swal.getConfirmButton().innerHTML =
                                    '<i class="bi bi-save me-1"></i> Save Note';

                            }

                        });

                    // Automatically load if form opens directly as For Review
                    if (defaultStatus === "borrower_review") {
                        loadExistingReviewNote();
                    }

                    $("#borrowerNote").trigger("focus");

                },

                preConfirm: () => {

                    const note = $("#borrowerNote").val().trim();

                    const status = $("#borrowerNoteStatus").val();

                    if (reviewNoteLoading) {

                        Swal.showValidationMessage(
                            "Please wait while checking existing review notes."
                        );

                        return false;

                    }

                    if (status === "borrower_review" && !reviewNoteLoaded) {

                        Swal.showValidationMessage(
                            "Unable to verify existing review note. Please try again."
                        );

                        return false;

                    }

                    if (!note) {

                        Swal.showValidationMessage(
                            "Please enter the note details."
                        );

                        return false;

                    }

                    if (!["normal", "borrower_review"].includes(status)) {

                        Swal.showValidationMessage(
                            "Invalid note status."
                        );

                        return false;

                    }

                    return {

                        borrower_id: borrowerId,

                        note_id: status === "borrower_review"
                            ? (existingNote?.note_id || "")
                            : "",

                        note: note,

                        status: status

                    };

                }

            }).then((result) => {

                if (!result.isConfirmed) {
                    return;
                }

                jsAddon.display.ajaxRequest({

                    url: addBorrowerNoteApi,

                    type: "POST",

                    payload: result.value,

                    dataType: "json"

                }).then((response) => {

                    if (response.isError) {

                        Swal.fire(
                            "Error",
                            response.message || "Unable to save borrower note.",
                            "error"
                        );

                        return;

                    }

                    Swal.fire({

                        icon: "success",

                        title: result.value.note_id
                            ? "Note Updated!"
                            : "Note Saved!",

                        text: response.message,

                        timer: 1500,

                        showConfirmButton: false

                    });

                    borrowerView.funx.loadBorrowerNotes();

                }).catch((error) => {

                    console.error("Borrower Note Error:", error);

                    Swal.fire(
                        "Error",
                        "Something went wrong while saving the note.",
                        "error"
                    );

                });

            });

        },




        renderIncentiveReport: function (data) {
            const records = data.records || [];
            const summary = data.summary || {};

            if (records.length === 0) {
                $("#incentiveReportEmpty").show();
                return;
            }

            // Show summary
            $("#incentiveReportSummary").show();
            $("#summaryTotalRecords").text(records.length);
            $("#summaryTotalAmount").text(jsAddon.display.money(summary.totalAmount || 0));
            $("#summaryPaidAmount").text(jsAddon.display.money(summary.totalPaid || 0));
            $("#summaryPendingAmount").text(jsAddon.display.money(summary.totalPending || 0));

            // Render table
            let html = '';
            let totalAmount = 0;

            $.each(records, function (index, row) {
                const statusBadge = borrowerView.funx.getStatusBadge(row.status);
                const actionButtons = borrowerView.funx.getActionButtons(row);
                const amount = parseFloat(row.incentive_amount) || 0;
                totalAmount += amount;
                html += `
                    <tr data-incentive-id="${row.incentive_id}">
                        <td>${index + 1}</td>
                        <td>${row.borrower_name || '-'}</td>
                        <td>${row.incentive_type_name || row.incentive_type || '-'}</td>
                        <td>${row.incentive_month ? moment(row.incentive_month).format('MMM YYYY') : '-'}</td>
                        <td class="text-end">${jsAddon.display.money(amount)}</td>
                        <td>${statusBadge}</td>
                        <td>${row.remarks || '-'}</td>
                        <td class="text-center">${actionButtons}</td>
                    </tr>
                `;
            });

            $("#incentiveReportTableBody").html(html);
            $("#reportFooterTotal").text(jsAddon.display.money(totalAmount));

            // Show container
            $("#incentiveReportContainer").show();

            // Store data for export
            borrowerView.currentData = {
                records: records,
                summary: summary
            };
        },
        bindEvents: function () {
            $("#btnGenerateIncentiveReport").click(function () {
                borrowerView.funx.generateIncentiveReport();
            });

            $("#btnExportIncentiveExcel").click(function () {
                borrowerView.funx.exportToExcel();
            });

            $("#btnExportIncentivePDF").click(function () {
                borrowerView.funx.exportToPDF();
            });

            // ✅ NEW: Delegate events for dynamic buttons
            $(document).off('click', '.btn-taken-incentive')
                .on('click', '.btn-taken-incentive', function () {
                   
                    const incentiveId = $(this).data('incentive-id');
                    const borrowerName = $(this).data('borrower');
                    const amount = $(this).data('amount');
                    const month = $(this).data('month');
                    const type = $(this).data('type');
                    borrowerView.funx.markAsTaken(incentiveId, borrowerName, amount,month, type);
                });

                  // ✅ NEW: Cancel button
            $(document).off('click', '.btn-cancel-incentive')
                .on('click', '.btn-cancel-incentive', function () {
                    const incentiveId = $(this).data('incentive-id');
                    const borrowerName = $(this).data('borrower');
                    const amount = $(this).data('amount');
                    borrowerView.funx.cancelIncentive(incentiveId, borrowerName, amount);
                });

            $(document).off('click', '.btn-generate-incentive')
                .on('click', '.btn-generate-incentive', function () {
                    const incentiveId = $(this).data('incentive-id');
                    const borrowerName = $(this).data('borrower');
                    const amount = $(this).data('amount');
                    const month = $(this).data('month');
                    const type = $(this).data('type');
                    borrowerView.funx.generateVoucher(incentiveId, borrowerName, amount, month, type);
                });
        },
        getActionButtons: function (row) {
            const status = String(row.status || '').toUpperCase();
            const incentiveId = row.incentive_id || '';

            if (status === 'PENDING') {
                return `
                    <div class="btn-group btn-group-sm" role="group">
                        <button class="btn btn-success btn-taken-incentive" 
                            data-incentive-id="${incentiveId}"
                            data-borrower="${row.borrower_name || ''}"
                            data-amount="${row.incentive_amount || 0}"
                            title="Mark as Taken/Paid">
                            <i class="bi bi-check-lg me-1"></i>Taken
                        </button>
                        <button class="btn btn-danger btn-cancel-incentive" 
                            data-incentive-id="${incentiveId}"
                            data-borrower="${row.borrower_name || ''}"
                            data-amount="${row.incentive_amount || 0}"
                            title="Cancel Incentive">
                            <i class="bi bi-x-lg me-1"></i>Cancel
                        </button>
                    </div>
                `;
            } else if (status === 'PAID') {
                return `
                    <button class="btn btn-primary btn-sm btn-generate-incentive" 
                        data-incentive-id="${incentiveId}"
                        data-borrower="${row.borrower_name || ''}"
                        data-amount="${row.incentive_amount || 0}"
                        data-month="${row.incentive_month || ''}"
                        data-type="${row.incentive_type_name || row.incentive_type || ''}"
                        title="Generate Voucher">
                        <i class="bi bi-file-earmark-text me-1"></i>Generate
                    </button>
                `;
            } else if (status === 'CANCELLED') {
                return `
                    <span class="badge bg-secondary">
                        <i class="bi bi-x-circle me-1"></i>CANCELLED
                    </span>
                `;
            }

            return `<span class="text-muted">-</span>`;
        },

        cancelIncentive: function (incentiveId, borrowerName, amount) {
            Swal.fire({
                title: 'Cancel Incentive?',
                html: `
                    <p>Borrower: <strong>${borrowerName}</strong></p>
                    <p>Amount: <strong>${jsAddon.display.money(amount)}</strong></p>
                    <div class="mt-3 text-start">
                        <label for="cancelRemarks" class="form-label fw-bold">
                            <span class="text-danger">*</span> Reason for Cancellation:
                        </label>
                        <textarea id="cancelRemarks" class="form-control" rows="3" 
                            placeholder="Enter reason for cancellation (required)..."></textarea>
                        <small class="text-muted">This reason will be saved in the remarks field.</small>
                    </div>
                    <p class="text-danger mt-3">
                        <i class="bi bi-exclamation-triangle me-1"></i>
                        This will change the status to <strong>CANCELLED</strong> and cannot be undone easily.
                    </p>
                `,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Yes, Cancel Incentive',
                cancelButtonText: 'No, Keep It',
                confirmButtonColor: '#dc3545',
                cancelButtonColor: '#6c757d',
                inputAttributes: {
                    'required': 'required'
                },
                preConfirm: () => {
                    const remarks = document.getElementById('cancelRemarks').value;
                    if (!remarks || remarks.trim() === '') {
                        Swal.showValidationMessage('Please enter a reason for cancellation.');
                        return false;
                    }
                    return remarks.trim();
                }
            }).then((result) => {
                if (!result.isConfirmed) return;

                const remarks = result.value;

                // Show loading
                Swal.fire({
                    title: 'Processing...',
                    allowOutsideClick: false,
                    didOpen: () => { Swal.showLoading(); }
                });

                jsAddon.display.ajaxRequest({
                    url: updateIncentiveStatusApi,
                    type: 'POST',
                    payload: {
                        incentive_id: incentiveId,
                        status: 'CANCELLED',
                        remarks: remarks
                    },
                    dataType: 'json'
                }).then(function (response) {
                    if (response.isError) {
                        Swal.fire('Error', response.message, 'error');
                        return;
                    }

                    Swal.fire({
                        icon: 'success',
                        title: 'Cancelled',
                        text: 'Incentive has been cancelled.',
                        timer: 1500,
                        showConfirmButton: false
                    });

                    // Refresh the report
                    try {
                        borrowerView.funx.generateIncentiveReport();
                    } catch (e) {
                        
                        console.error('Refresh error:', e);
                        location.reload();
                    }

                }).catch(function (error) {
                    
                    console.error('Error:', error);
                    Swal.fire('Error', 'Failed to cancel incentive.', 'error');
                });
            });
        },

        markAsTaken: function (incentiveId, borrowerName, amount,month, type) {
            Swal.fire({
                title: 'Mark as Taken?',
                html: `
                    <p>Borrower: <strong>${borrowerName}</strong></p>
                    <p>Amount: <strong>${jsAddon.display.money(amount)}</strong></p>
                    <p class="text-muted">This will change the status to <strong>PAID</strong>.</p>
                `,
                icon: 'question',
                showCancelButton: true,
                confirmButtonText: 'Yes, Mark as Taken',
                cancelButtonText: 'Cancel',
                confirmButtonColor: '#198754',
                cancelButtonColor: '#6c757d'
            }).then((result) => {
                if (!result.isConfirmed) return;

                // Show loading
                Swal.fire({
                    title: 'Processing...',
                    allowOutsideClick: false,
                    didOpen: () => { Swal.showLoading(); }
                });

                jsAddon.display.ajaxRequest({
                    url: updateIncentiveStatusApi,
                    type: 'POST',
                    payload: {
                        incentive_id: incentiveId,
                        status: 'PAID'
                    },
                    dataType: 'json'
                }).then(function (response) {
                    console.log('Response:', response);

                    if (response.isError) {
                        Swal.fire('Error', response.message, 'error');
                        return;
                    }

                    Swal.fire({
                        icon: 'success',
                        title: 'Success',
                        text: 'Incentive marked as taken/paid.',
                        timer: 1500,
                        showConfirmButton: false
                    }).then(() => {
                        // Simple reload if report refresh fails
                        try {
                            borrowerView.funx.generateIncentiveReport();
                            borrowerView.funx.generateVoucher(incentiveId, borrowerName, amount, month, type);

                        } catch (e) {
                            console.warn('Report refresh failed, reloading page:', e);
                            location.reload();
                        }
                    });

                }, function (error) {
                    // ✅ Handle rejection in second .then() argument instead of .catch()
                    console.error('Request failed:', error);
                    
                    let errorMsg = 'Failed to update status.';
                    if (error.responseJSON?.message) {
                        errorMsg = error.responseJSON.message;
                    }
                    
                    Swal.fire('Error', errorMsg, 'error');
                });
                
            });
        },

        generateVoucher: function (incentiveId, borrowerName, amount, month, type) {
            // Prepare data object
            const voucherData = {
                incentive_id: incentiveId
            };

            // Encode to base64
            const jsonString = JSON.stringify(voucherData);
            const encodedData = encodeURIComponent(btoa(jsonString));

            // Open PDF in new window
            const pdfUrl = incentiveVoucherPdfApi + '?data=' + encodedData;
            window.open(pdfUrl, '_blank');

            // Optional: Log for debugging
            console.log('Opening voucher PDF:', pdfUrl);
        },

        getStatusBadge: function (status) {
            switch (String(status).toUpperCase()) {
                case "PAID":
                    return '<span class="badge bg-success">PAID</span>';
                case "PENDING":
                    return '<span class="badge bg-warning text-dark">PENDING</span>';
                case "CANCELLED":
                    return '<span class="badge bg-secondary">CANCELLED</span>';
                default:
                    return '<span class="badge bg-light text-dark">' + (status || '-') + '</span>';
            }
        },

        exportToExcel: function () {
            if (!borrowerView.currentData) return;

            const data = borrowerView.currentData.records;
            if (data.length === 0) {
                Swal.fire("Info", "No data to export.", "info");
                return;
            }

            // Create worksheet data
            const wsData = [
                ["Borrower Incentives Report"],
                ["Generated: " + new Date().toLocaleString()],
                [],
                ["#", "Borrower", "Incentive Type", "Month", "Amount", "Status", "Remarks"]
            ];

            $.each(data, function (index, row) {
                wsData.push([
                    index + 1,
                    row.borrower_name || '-',
                    row.incentive_type_name || row.incentive_type || '-',
                    row.incentive_month || '-',
                    row.incentive_amount || 0,
                    row.status || '-',
                    row.remarks || ''
                ]);
            });

            // Add total row
            const total = data.reduce((sum, row) => sum + (parseFloat(row.incentive_amount) || 0), 0);
            wsData.push([]);
            wsData.push(["", "", "", "TOTAL:", total, "", ""]);

            // Create workbook and download
            const wb = XLSX.utils.book_new();
            const ws = XLSX.utils.aoa_to_sheet(wsData);
            XLSX.utils.book_append_sheet(wb, ws, "Incentives");
            XLSX.writeFile(wb, "Incentives_Report_" + $("#reportYear").val() + ".xlsx");

            Swal.fire({
                icon: "success",
                title: "Exported",
                text: "Report exported to Excel.",
                timer: 1500,
                showConfirmButton: false
            });
        },

        exportToPDF: function () {
            Swal.fire("Info", "PDF export coming soon.", "info");
        },
        fetchBorrower:() => {
      
            if (isFetching == true) return;
            isFetching = true;
            $.ajax({
                url: 'https://bplcapi.doitcebutech.com/borrower/all?is_active=1',
                type: 'GET',
                dataType: 'json',
                success: function (response) {

                    let newData = response.all;
                    
                    borrowerList = newData;

                    let compressed = LZString.compressToUTF16(
                        JSON.stringify(newData)
                    );

                    let oldCache = localStorage.getItem(cacheKey);

                    // only update if changed
                    if (oldCache !== compressed) {
                        localStorage.setItem(cacheKey, compressed);

                        borrowerView.funx.fillBorrowerDropdown(newData);
                    }

                },
                complete: function () {
                    isFetching = false;
                },
                error: function () {
                    console.log("API failed");
                }
            });
        },
        fetchProducts:() => {
             jsAddon.display.ajaxRequest({
                type:'GET',
                url: `${loanproductsApi}`,
                dataType:'json'
            })
            .then((response)=>{

                if(response.isError){

                    Swal.fire({

                        icon:'error',

                        title:'Error',

                        text:response.message

                    });

                    return;

                }

                borrowerView.loanProducts = response.data;

            });
           
        },
        fetchBorowers: () => {

            jsAddon.display.ajaxRequest({
                type: 'GET',
                url: `${borrowerAllApi}`,
                dataType: 'json'
            })
            .then((response) => {

                if (response.isError) {

                    Swal.fire({
                        icon: 'error',
                        title: 'Error',
                        text: response.message
                    });

                    return;
                }

                // SAVE ALL BORROWERS
                borrowerView.borrowers = response.data;

                console.log(
                    'Borrowers loaded:',
                    borrowerView.borrowers
                );

            })
            .catch((error) => {

                console.error(
                    'Failed to fetch borrowers:',
                    error
                );

            });

        },
        changeBorrower: () => {

            const borrowers = borrowerView.borrowers || [];

            if (!borrowers.length) {

                Swal.fire({
                    icon: 'warning',
                    title: 'Borrowers not loaded',
                    text: 'Please wait for the borrower list to finish loading.'
                });

                return;
            }


            Swal.fire({

                title: 'Change Borrower',

                html: `
                    <div class="text-start">

                        <label
                            for="changeBorrowerSelect"
                            class="form-label fw-semibold">

                            Search Borrower

                        </label>

                        <select
                            id="changeBorrowerSelect"
                            class="form-select"
                            style="width:100%">

                            <option value="">
                                Search borrower...
                            </option>

                        </select>

                    </div>
                `,

                width: '600px',

                showCancelButton: true,

                confirmButtonText: 'Open Borrower',

                cancelButtonText: 'Cancel',

                confirmButtonColor: '#0d6efd',

                didOpen: () => {

                    const select =
                        $('#changeBorrowerSelect');


                    // Add borrowers
                    borrowers.forEach((borrower) => {

                        const fullName = [
                            borrower.last_name,
                            borrower.first_name,
                            borrower.middle_name
                        ]
                        .filter(value =>
                            value &&
                            value.trim() !== ''
                        )
                        .join(', ');


                        const option = new Option(

                            `${fullName} — ID: ${borrower.borrower_id}`,

                            borrower.borrower_id,

                            false,
                            false

                        );


                        select.append(option);

                    });


                    // Initialize Select2
                    select.select2({

                        placeholder:
                            'Search borrower by name or ID...',

                        allowClear: true,

                        width: '100%',

                        dropdownParent:
                            $('.swal2-container'),

                        matcher: function(params, data) {

                            if ($.trim(params.term) === '') {
                                return data;
                            }

                            const term =
                                params.term.toLowerCase();

                            const text =
                                data.text.toLowerCase();

                            if (
                                text.indexOf(term) > -1
                            ) {
                                return data;
                            }

                            return null;

                        }

                    });

                },

                preConfirm: () => {

                    const borrowerId =
                        $('#changeBorrowerSelect').val();


                    if (!borrowerId) {

                        Swal.showValidationMessage(
                            'Please select a borrower.'
                        );

                        return false;
                    }


                    return borrowerId;

                }

            }).then(async (result) => {

                if (!result.isConfirmed) {
                    return;
                }


                
                borrowerId =
                    result.value;


                const newUrl =
                    `borrower?id=${encodeURIComponent(borrowerId)}`;

                // Change URL without reloading
                window.history.pushState(
                    { borrowerId: borrowerId },
                    '', 
                    newUrl
                );


                // Reload only the borrower-related data
                await borrowerView.funx.getBorrower();
                await borrowerView.funx.getLoans();
                await borrowerView.funx.getPaymentReport();
                await borrowerView.funx.generateSchedule();

            });

        },
        fillBorrowerDropdown:(data) => {

            let $select = $("#bplc_borrower");

            $select.empty();

            $select.append(`
                <option value="">SELECT A BORROWER</option>
            `);

            $.each(data, function (k, v) {

                let fullName = `${v.firstname || ''} ${v.lastname || ''}`;

                $select.append(`
                    <option
                        value="${v.borrower_id}"
                        data-lastname="${v.lastname}"
                        data-firstname="${v.firstname}"
                        data-middlename="${v.middlename}"
                        data-mobile="${v.mobile}"
                        data-email="${v.email}"
                        data-present_address="${v.present_address}"
                        data-birthdate="${v.birthdate}"
                        data-income="${v.income}"
                        data-gender="${v.gender}"
                        data-position_type="${v.position_type}">
                        ${fullName}
                    </option>
                `);
            });
            $("#bplc_borrower").select2({
                width: 'resolve',
                dropdownParent: $('#borrowerModal'),
                placeholder: "Search borrower...",
                allowClear: true
            });
        },
        fillLoanProductDropdown: () => {

            let $select = $("#loan_product_id");

            if ($select.hasClass("select2-hidden-accessible")) {
                $select.select2('destroy');
            }

            $select.empty();

            $select.append(`
                <option value="">SELECT A PRODUCT</option>
            `);

            $.each(borrowerView.loanProducts, function (k, v) {

                $select.append(`
                    <option
                        value="${v.loan_product_id}"
                        data-description="${v.description || ''}"
                        data-interest_rate="${v.interest_rate || 0}"
                        data-processing_fee_percent="${v.processing_fee_percent || 0}"
                        data-penalty_rate="${v.penalty_rate || 0}"
                        data-max_term="${v.max_term || 0}"
                        data-min_amount="${v.min_amount || 0}"
                        data-max_amount="${v.max_amount || 0}">
                        ${v.product_name}
                    </option>
                `);
            });

            setTimeout(function () {

                $select.select2({
                    width: '100%',
                    dropdownParent: $('#loanModal'),
                    placeholder: "Search Loan Products...",
                    allowClear: true
                });

                // Product selected
                $select.off('change.loanProduct').on('change.loanProduct', function () {

                    let selected = $(this).find(':selected');

                    let interestRate = parseFloat(selected.data('interest_rate')) || 0;
                    let processingFeePercent = parseFloat(selected.data('processing_fee_percent')) || 0;
                    let maxTerm = parseInt(selected.data('max_term')) || 0;
                    let minAmount = parseFloat(selected.data('min_amount')) || 0;
                    let maxAmount = parseFloat(selected.data('max_amount')) || 0;

                    // Populate fields
                    $("#approved_interest_rate").val(interestRate);
                    $("#loan_terms").val(maxTerm);

                    // Set loan amount restrictions
                    $("#loan_amount")
                        .attr('min', minAmount)
                        .attr('max', maxAmount)
                        .attr('placeholder', `Min: ${minAmount} | Max: ${maxAmount}`);

                    // Store processing fee %
                    $("#approved_processing_fee")
                        .data('processing_fee_percent', processingFeePercent);

                    // Trigger calculation if amount already entered
                    $("#loan_amount").trigger('keyup');
                });

            }, 100);
        },
        getBorrower:()=>{

            jsAddon.display.ajaxRequest({
                type:'GET',
                url: `${borrowerApi}?borrower_id=${borrowerId}`,
                dataType:'json'
            })
            .then((response)=>{

                if(response.isError){

                    Swal.fire({

                        icon:'error',

                        title:'Error',

                        text:response.message

                    });

                    return;

                }
                borrowerView.borowerDetails = response.data[0];
                borrowerView.funx.renderBorrower(
                    response.data[0]
                );

            });

        },
        getLoans:(status = 'released')=>{

            return new Promise((resolve,reject)=>{
                jsAddon.display.ajaxRequest({

                        type:'GET',
                        url: `${loanApi}?borrower_id=${borrowerId}&status=${status}`,
                        dataType:'json'

                    })
                    .then((response)=>{

                        if(response.isError){

                            Swal.fire({

                                icon:'error',

                                title:'Error',

                                text:response.message

                            });

                            return;

                        }

                        borrowerView.loans =
                            response.data;
                        borrowerView.salary =
                            response.salary;
                        borrowerView.allPayments =
                            response.payments;

                        borrowerView.funx.renderLoans(
                            response.data
                        );

                        borrowerView.funx.summary(
                            response.data,response
                        );
                        resolve(true);

                    });
            })

        },
        
        getPaymentReport:()=>{

            let year =
                $("#schedule_year").val();

            return jsAddon.display.ajaxRequest({

                type:'GET',

                url:get_payment_report,

                payload:{
                    borrower_id:borrowerId,
                    year:year
                },

                dataType:'json'

            })
            .then((response)=>{

                borrowerView.salary =
                    response.salary || [];

                borrowerView.settlements =
                    response.settlements || [];

                borrowerView.payments =
                response.payments || [];
                borrowerView.bonusCollections = [];
                borrowerView.incentives = response.incentives || [];


                $.each(borrowerView.loans, function (_, loan) {

                    if (loan.bonus_deductions && loan.bonus_deductions.length > 0) {

                        $.each(loan.bonus_deductions, function (_, bonus) {

                            borrowerView.bonusCollections.push({

                                loan_id: loan.loan_id,
                                loan_product_id: loan.loan_product_id,
                                product_name: loan.product_name,

                                bonus_deduction_id: bonus.bonus_deduction_id,
                                deduction_type: bonus.deduction_type,
                                amount: bonus.amount,
                                expected_amount: bonus.amount,

                                is_paid: bonus.is_paid,
                                payment_date: bonus.payment_date,
                                payment_id: bonus.payment_id

                            });

                        });

                    }

                });
                return response;

            });

        },
        
        renderBorrower: (row) => {

            if (!row) {
                console.error("renderBorrower(): borrower is undefined.", row);
                return;
            }

            $("#borrowerName").text(
                `${row.last_name}, ${row.first_name} ${row.middle_name ?? ""}`
            );

            $("#borrowerId").text(row.borrower_id);
            $("#borrowerCreated").text(row.created_at);
            $("#borrowerMobile").text(row.mobile_no);
            $("#borrowerEmail").text(row.email_address);
            $("#borrowerAddress").text(row.home_address);
            $("#borrowerCivilStatus").text(row.civil_status);
            $("#borrowerGender").text(row.gender);
            $("#borrowerDob").text(row.date_of_birth);

            $("#borrowerStatus")
                .removeClass()
                .addClass(
                    row.isActive == 1
                        ? "badge bg-success"
                        : "badge bg-danger"
                )
                .text(
                    row.isActive == 1
                        ? "ACTIVE"
                        : "INACTIVE"
                );
        },
        summary:(data,response)=>{
            

            let totalLoanAmount = 0;
            let totalBalance = 0;
            let totalInterestBalance = 0;
            let totalNextDueAmount = 0;

            let earliestDueDate = null;

            $.each(
                data,
                function(_,loan){

                    totalLoanAmount +=
                        parseFloat(
                            loan.loan_amount || 0
                        );

                    totalBalance +=
                        parseFloat(
                            loan.total_balance || 0
                        );

                    totalInterestBalance +=
                        parseFloat(
                            loan.interest_balance || 0
                        );

                    totalNextDueAmount +=
                        parseFloat(
                            loan.next_due_amount || 0
                        );

                    if(
                        loan.next_due_date
                    ){

                        let dueDate =
                            new Date(
                                loan.next_due_date
                            );

                        if(
                            earliestDueDate === null ||
                            dueDate < earliestDueDate
                        ){
                            earliestDueDate = dueDate;
                        }

                    }

                }
            );

            let paymentPercentage = 0;

            if(
                totalLoanAmount > 0
            ){

                paymentPercentage =

                    (
                        (
                            totalLoanAmount -
                            totalBalance
                        )

                        /

                        totalLoanAmount

                    ) * 100;

            }

            $("#loanAmount").text(
                "₱" +
                totalLoanAmount.toLocaleString(
                    undefined,
                    {
                        minimumFractionDigits:2,
                        maximumFractionDigits:2
                    }
                )
            );

            $("#totalBalance").text(
                "₱" +
                totalBalance.toLocaleString(
                    undefined,
                    {
                        minimumFractionDigits:2,
                        maximumFractionDigits:2
                    }
                )
            );

            $("#interestBalance").text(
                "₱" +
                totalInterestBalance.toLocaleString(
                    undefined,
                    {
                        minimumFractionDigits:2,
                        maximumFractionDigits:2
                    }
                )
            );

            $("#paymentPercentage").text(
                paymentPercentage.toFixed(2) +
                "%"
            );

            $("#nextDueDate").text(
                earliestDueDate
                    ? earliestDueDate.toLocaleDateString()
                    : "-"
            );

            $("#nextDueAmount").text(
                "₱" +
                totalNextDueAmount.toLocaleString(
                    undefined,
                    {
                        minimumFractionDigits:2,
                        maximumFractionDigits:2
                    }
                )
            );

            let pendingLoans = data.filter(function(loan){

                return String(
                    loan.status
                ).toUpperCase() === 'PENDING';

            });

  
            let activeLoan = data.filter(function(loan){

                return String(
                    loan.status
                ).toUpperCase() === 'RELEASED';

            });

        

            $("#pendingLoans").text(
                response.pendingLoanCount
            );
            $("#activeLoans").text(
                response.activeLoanCount
            );

        },
        viewLoan: function (loan) {

            // --------------------------
            // Bonus Deduction Table
            // --------------------------
            let bonusHtml = '';

            if (loan.bonus_deductions && loan.bonus_deductions.length > 0) {

                let totalBonus = 0;

                bonusHtml = `
                    <hr>

                    <h5 class="text-primary mb-3">
                        Bonus Deductions
                    </h5>

                    <table class="table table-bordered table-hover table-sm">

                        <thead class="table-light">

                            <tr>
                                <th width="40">#</th>
                                <th>Deduction Type</th>
                                <th class="text-end">Amount</th>
                            </tr>

                        </thead>

                        <tbody>
                `;

                loan.bonus_deductions.forEach(function(item, index){

                    let amount = parseFloat(item.amount || 0);

                    totalBonus += amount;

                    bonusHtml += `
                        <tr>

                            <td>${index + 1}</td>

                            <td>
                                ${item.deduction_type}
                            </td>

                            <td class="text-end">
                                ₱${amount.toLocaleString(undefined,{
                                    minimumFractionDigits:2,
                                    maximumFractionDigits:2
                                })}
                            </td>


                        </tr>
                    `;

                });

                bonusHtml += `
                        </tbody>

                        <tfoot>

                            <tr class="table-warning fw-bold">

                                <td colspan="2" class="text-end">
                                    Total Bonus Deduction
                                </td>

                                <td class="text-end">
                                    ₱${totalBonus.toLocaleString(undefined,{
                                        minimumFractionDigits:2,
                                        maximumFractionDigits:2
                                    })}
                                </td>

                                <td></td>

                            </tr>

                        </tfoot>

                    </table>
                `;

            } else {

                bonusHtml = `
                    <hr>

                    <h5 class="text-primary mb-3">
                        Bonus Deductions
                    </h5>

                    <div class="alert alert-light border mb-0">
                        No bonus deductions found.
                    </div>
                `;
            }

            // --------------------------
            // SweetAlert
            // --------------------------

            Swal.fire({

                title: '<h4>Loan Information</h4>',

                width: '950px',

                confirmButtonText: 'Close',

                html: `

                <div class="container-fluid text-start">

                    <div class="row">

                        <div class="col-md-6 mb-3">
                            <strong>Borrower</strong><br>
                            ${loan.borrower_name}
                        </div>

                        <div class="col-md-6 mb-3">
                            <strong>Status</strong><br>

                            <span class="badge bg-success">
                                ${loan.status}
                            </span>

                        </div>

                        <div class="col-md-6 mb-3">
                            <strong>Loan ID</strong><br>
                            ${loan.loan_id}
                        </div>

                        <div class="col-md-6 mb-3">
                            <strong>Loan Product</strong><br>
                            ${loan.product_name}
                        </div>

                        <div class="col-md-6 mb-3">
                            <strong>Loan Amount</strong><br>
                            ₱${parseFloat(loan.loan_amount || 0).toLocaleString()}
                        </div>

                        <div class="col-md-6 mb-3">
                            <strong>Net Proceeds</strong><br>
                            ₱${parseFloat(loan.net_proceeds || 0).toLocaleString()}
                        </div>

                        <div class="col-md-6 mb-3">
                            <strong>Interest Rate</strong><br>
                            ${loan.approved_interest_rate}%
                        </div>

                        <div class="col-md-6 mb-3">
                            <strong>Interest Amount</strong><br>
                            ₱${parseFloat(loan.interest_amount || 0).toLocaleString()}
                        </div>

                        div class="col-md-6 mb-3">
                            <strong>Processing Fee</strong><br>
                            ₱${parseFloat(loan.approved_processing_fee || 0).toLocaleString()}
                        </div>

                        <div class="col-md-6 mb-3">
                            <strong>Processing Amount</strong><br>
                            ₱${parseFloat(loan.processingfee_amount || 0).toLocaleString()}
                        </div>

                        <div class="col-md-6 mb-3">
                            <strong>Loan Term</strong><br>
                            ${loan.loan_terms} Month(s)
                        </div>

                        <div class="col-md-6 mb-3">
                            <strong>Release Date</strong><br>
                            ${loan.release_date ?? '-'}
                        </div>

                        <div class="col-md-6 mb-3">
                            <strong>Next Due Date</strong><br>
                            ${loan.next_due_date ?? '-'}
                        </div>

                        <div class="col-md-6 mb-3">
                            <strong>Next Due Amount</strong><br>
                            ₱${parseFloat(loan.next_due_amount || 0).toLocaleString()}
                        </div>

                        <div class="col-md-6 mb-3">
                            <strong>Monthly Interest Deduction</strong><br>
                            ₱${parseFloat(loan.monthly_interest_deduction || 0).toLocaleString()}
                        </div>

                    </div>

                    <hr>

                    <h5 class="text-primary mb-3">
                        Loan Balances
                    </h5>

                    <div class="row">

                        <div class="col-md-4 mb-3">
                            <strong>Principal Balance</strong><br>
                            ₱${parseFloat(loan.principal_balance || 0).toLocaleString()}
                        </div>

                        <div class="col-md-4 mb-3">
                            <strong>Interest Balance</strong><br>
                            ₱${parseFloat(loan.interest_balance || 0).toLocaleString()}
                        </div>

                        <div class="col-md-4 mb-3">
                            <strong>Penalty Balance</strong><br>
                            ₱${parseFloat(loan.penalty_balance || 0).toLocaleString()}
                        </div>

                        <div class="col-md-4 mb-3">
                            <strong>Total Principal Paid</strong><br>
                            ₱${parseFloat(loan.total_principal_paid || 0).toLocaleString()}
                        </div>

                        <div class="col-md-4 mb-3">
                            <strong>Total Interest Paid</strong><br>
                            ₱${parseFloat(loan.total_interest_paid || 0).toLocaleString()}
                        </div>

                        <div class="col-md-4 mb-3">
                            <strong>Total Penalty Paid</strong><br>
                            ₱${parseFloat(loan.total_penalty_paid || 0).toLocaleString()}
                        </div>

                    </div>

                    <div class="alert alert-danger">

                        <strong>Total Outstanding Balance :</strong>

                        ₱${parseFloat(loan.total_balance || 0).toLocaleString()}

                    </div>

                    <hr>

                    <h5 class="text-primary">
                        Loan Purpose
                    </h5>

                    <div class="border rounded p-3 bg-light mb-3">

                        ${loan.loan_purpose ?? ''}

                    </div>

                    ${bonusHtml}

                </div>

                `

            });

        },
        renderLoans:(data)=>{

            let html = '';

            $.each(data,function(i,row){

                html += `

                <tr>

                    <td>

                        LN-${row.loan_id}

                    </td>

                    <td>

                        ₱${parseFloat(
                            row.loan_amount
                        ).toLocaleString()}

                    </td>

                    <td>

                        ${row.product_name}

                    </td>

                    <td>

                        ${row.loan_terms}
                        Months

                    </td>

                    <td>

                        ${row.approved_interest_rate}%

                    </td>

                    <td>

                        <span class="badge bg-success">

                            ${row.status}

                        </span>

                    </td>

                    <td>

                        ₱${parseFloat(
                            row.total_balance
                        ).toLocaleString()}

                    </td>

                    <td>

                        ${row.created_at}

                    </td>

                    <td>

                        <div class="dropdown">

                            <button
                                class="btn btn-primary btn-sm dropdown-toggle"
                                type="button"
                                data-bs-toggle="dropdown"
                                aria-expanded="false">

                                Actions

                            </button>

                            <ul class="dropdown-menu">

                                <li>
                                    <a class="dropdown-item"
                                    href="#"
                                    onclick='borrowerView.funx.viewLoan(${JSON.stringify(row)})'>
                                        <i class="bi bi-eye me-2"></i>
                                        View Loan
                                    </a>
                                </li>

                                <li>
                                    <a class="dropdown-item"
                                    href="#"
                                    onclick='borrowerView.funx.showLoanComakers(${row.loan_id})'>
                                        <i class="bi bi-eye me-2"></i>
                                        View Comakers
                                    </a>
                                </li>

                                <li>
                                    <a class="dropdown-item"
                                    href="#"
                                    onclick="borrowerView.funx.loadSchedules(${row.loan_id})">
                                        <i class="bi bi-calendar3 me-2"></i>
                                        View Schedules
                                    </a>
                                </li>

                                <li>
                                    <a class="dropdown-item"
                                    href="#"
                                    onclick="borrowerView.funx.loadPayments(${row.loan_id})">
                                        <i class="bi bi-cash-stack me-2"></i>
                                        View Payments
                                    </a>
                                </li>

                                <li>
                                    <a class="dropdown-item"
                                    href="#"
                                    onclick="borrowerView.funx.contract(${row.loan_id})">
                                        <i class="bi bi-file-earmark-text me-2"></i>
                                        Loan Contract
                                    </a>
                                </li>
                                
                                <li>
                                    <a class="dropdown-item"
                                    href="#"
                                    onclick="borrowerView.funx.addendum(${row.loan_id})">
                                        <i class="bi bi-file-earmark-text me-2"></i>
                                        Loan Addendum
                                    </a>
                                </li>

                                <li><hr class="dropdown-divider"></li>

                                <li>
                                    <a class="dropdown-item text-warning"
                                    href="#"
                                    onclick='borrowerView.funx.openUpdateSchedule(${JSON.stringify(row)})'>
                                        <i class="bi bi-pencil-square me-2"></i>
                                        Update Schedule
                                    </a>
                                </li>
                                 <li>
                                    <a class="dropdown-item text-success"
                                    href="#"
                                    onclick='borrowerView.funx.openUpdateDetails(${JSON.stringify(row)})'>
                                        <i class="bi bi-pencil-square me-2"></i>
                                        Update Details
                                    </a>
                                </li>
                                <li>
                                    <a class="dropdown-item text-danger"
                                    href="#"
                                    onclick='borrowerView.funx.openVoidLoan(${JSON.stringify(row)})'>
                                        <i class="bi bi-x-square me-2"></i>
                                        Void Loan
                                    </a>
                                </li>

                            </ul>

                        </div>

                    </td>

                </tr>

                `;

            });

            if (!borrowerView.loanTable) {

                $("#loanBody").html(html);

                borrowerView.loanTable = $("#loanTable").DataTable({
                    responsive: true
                });

            } else {

                borrowerView.loanTable.clear();

                $("#loanBody").html(html);

                borrowerView.loanTable.rows.add($("#loanBody tr"));

                borrowerView.loanTable.draw(false);

            }

        },

        openUpdateSchedule:function(loan){
            let userdata = JSON.parse(

                localStorage.getItem("userdata") || "{}"

            );
            Swal.fire({

                title: "Update Loan Schedule",

                width: 700,

                html: `

                    <div class="row g-3 text-start">

                        <div class="col-md-6">

                            <label class="form-label">
                                Loan Amount
                            </label>

                            <input
                                id="swalLoanAmount"
                                class="form-control"
                                type="number"
                                value="${loan.loan_amount}">

                        </div>

                        <div class="col-md-6">

                            <label class="form-label">
                                Loan Terms
                            </label>

                            <input
                                id="swalLoanTerms"
                                class="form-control"
                                type="number"
                                value="${loan.loan_terms}">

                        </div>

                        <div class="col-md-6">

                            <label class="form-label">
                                Interest Rate
                            </label>

                            <input
                                id="swalInterest"
                                class="form-control"
                                type="number"
                                step="0.01"
                                value="${loan.approved_interest_rate}">

                        </div>

                        <div class="col-md-6">

                            <label class="form-label">
                                Processing Fee
                            </label>

                            <input
                                id="swalProcessingFee"
                                class="form-control"
                                type="number"
                                step="0.01"
                                value="${loan.approved_processing_fee}">

                        </div>

                        <div class="col-md-6">

                            <label class="form-label">
                                Release Date
                            </label>

                            <input
                                id="swalReleaseDate"
                                class="form-control"
                                type="date"
                                value="${loan.release_date}">

                        </div>

                        <div class="col-md-6">

                            <label class="form-label">
                                Monthly Deduction
                            </label>

                            <input
                                id="swalInterestDeductionAmount"
                                class="form-control"
                                type="number"
                                value="${loan.monthly_interest_deduction}">

                        </div>

                        <div class="col-md-12">

                            <label class="form-label">
                                Reason
                            </label>

                            <textarea
                                id="swalVoidReason"
                                class="form-control"></textarea>

                        </div>

                    </div>

                `,

                showCancelButton:true,

                confirmButtonText:"Update",

                confirmButtonColor:"#0d6efd",

                preConfirm: function(){

                    return {

                        loan_id:

                            loan.loan_id,

                        loan_product_id:

                            loan.loan_product_id,

                        loan_amount:

                            $("#swalLoanAmount").val(),

                        loan_terms:

                            $("#swalLoanTerms").val(),

                        approved_interest_rate:

                            $("#swalInterest").val(),

                        approved_processing_fee:

                            $("#swalProcessingFee").val(),

                        release_date:

                            $("#swalReleaseDate").val(),
                        monthly_interest_deduction:

                            $("#swalInterestDeductionAmount").val(),
                        delete_by :userdata.userid,
                        void_reason:$("#swalVoidReason").val()

                    };

                }

            }).then(function(result){

                if(!result.isConfirmed)
                    return;

                jsAddon.display.ajaxRequest({

                    url:

                        updateScheduleApi,

                    type:

                        "POST",

                    payload:

                        result.value,

                    dataType:

                        "json"

                }).then(function(response){

                    if(response.isError){

                        Swal.fire(
                            "Error",
                            response.message,
                            "error"
                        );

                        return;
                    }

                    Swal.fire({

                        icon:"success",

                        title:"Success",

                        text:response.message,

                        timer:1500,

                        showConfirmButton:false

                    });

                    borrowerView.funx.loadSchedules(
                        loan.loan_id
                    );

                    loanPage.funx.loadLoans();

                });

            });

        },
        openUpdateDetails:function(loan){
            let userdata = JSON.parse(

                localStorage.getItem("userdata") || "{}"

            );
            Swal.fire({

                title: "Update Loan Details",

                width: 700,

                html: `

                    <div class="row g-3 text-start">

                        <div class="col-md-6">

                            <label class="form-label">
                                Loan Amount
                            </label>

                            <input
                                id="swalLoanAmount"
                                class="form-control"
                                type="number"
                                value="${loan.loan_amount}">

                        </div>

                        <div class="col-md-6">

                            <label class="form-label">
                                Loan Terms
                            </label>

                            <input
                                id="swalLoanTerms"
                                class="form-control"
                                type="number"
                                value="${loan.loan_terms}">

                        </div>

                        <div class="col-md-6">

                            <label class="form-label">
                                Interest Rate
                            </label>

                            <input
                                id="swalInterest"
                                class="form-control"
                                type="number"
                                step="0.01"
                                value="${loan.approved_interest_rate}">

                        </div>

                        <div class="col-md-6">

                            <label class="form-label">
                                Processing Fee
                            </label>

                            <input
                                id="swalProcessingFee"
                                class="form-control"
                                type="number"
                                step="0.01"
                                value="${loan.approved_processing_fee}">

                        </div>

                      

                        <div class="col-md-6">

                            <label class="form-label">
                                Monthly Deduction
                            </label>

                            <input
                                id="swalInterestDeductionAmount"
                                class="form-control"
                                type="number"
                                value="${loan.monthly_interest_deduction}">

                        </div>

                        <div class="col-md-12">

                            <label class="form-label">
                                Reason
                            </label>

                            <textarea
                                id="swalVoidReason"
                                class="form-control"></textarea>

                        </div>

                    </div>

                `,

                showCancelButton:true,

                confirmButtonText:"Update",

                confirmButtonColor:"#0d6efd",

                preConfirm: function(){

                    return {

                        loan_id:

                            loan.loan_id,

                        loan_product_id:

                            loan.loan_product_id,

                        loan_amount:

                            $("#swalLoanAmount").val(),

                        loan_terms:

                            $("#swalLoanTerms").val(),

                        approved_interest_rate:

                            $("#swalInterest").val(),

                        approved_processing_fee:

                            $("#swalProcessingFee").val(),
                        monthly_interest_deduction:

                            $("#swalInterestDeductionAmount").val(),
                        delete_by :userdata.userid,
                        void_reason:$("#swalVoidReason").val()

                    };

                }

            }).then(function(result){

                if(!result.isConfirmed)
                    return;

                jsAddon.display.ajaxRequest({

                    url:

                        updateDetailsApi,

                    type:

                        "POST",

                    payload:

                        result.value,

                    dataType:

                        "json"

                }).then(function(response){

                    if(response.isError){

                        Swal.fire(
                            "Error",
                            response.message,
                            "error"
                        );

                        return;
                    }

                    Swal.fire({

                        icon:"success",

                        title:"Success",

                        text:response.message,

                        timer:1500,

                        showConfirmButton:false

                    });

                    borrowerView.funx.loadSchedules(
                        loan.loan_id
                    );

                    loanPage.funx.loadLoans();

                });

            });

        },

        openVoidLoan: function (loan) {
            
            let userdata = JSON.parse(

            localStorage.getItem("userdata") || "{}"

            );

            if (userdata.usertype !== "Admin") {

                Swal.fire({

                    icon: "error",

                    title: "Access Denied",

                    html: `
                        <p>Only <strong>Administrators</strong> are allowed to void a loan.</p>
                        <p>Please request assistance from your administrator.</p>
                    `,

                    confirmButtonColor: "#dc3545"

                });

                return;

            }

            Swal.fire({

                title: "Sending OTP...",
                html: "Please wait while we send a One-Time Password (OTP) for your loan deletion request.",
                allowOutsideClick: false,
                allowEscapeKey: false,
                didOpen: () => {
                    Swal.showLoading();
                }

            });

            jsAddon.display.ajaxRequest({

                url: sendLoanOtpApi,

                type: "POST",

                payload: {

                    userid: userdata.userid,
                    loan_id: loan.loan_id,
                    request_type:'delete_loan'

                },

                dataType: "json"

            }).then(function(response){
                 Swal.close(); // Close loading dialog
                if(response.isError){

                    Swal.fire(
                        "Error",
                        response.message,
                        "error"
                    );

                    return;
                }

                  Swal.fire({

                        title: "Void Loan",

                        icon: "warning",

                        width: 650,

                        html: `

                            <div class="text-start">

                                <div class="alert alert-warning">

                                    <i class="bi bi-exclamation-triangle-fill me-2"></i>

                                    You are about to void this loan schedule.

                                </div>

                                <table class="table table-sm table-borderless">

                                    <tr>
                                        <th width="35%">Borrower</th>
                                        <td>${loan.borrower_name || '-'}</td>
                                    </tr>

                                    <tr>
                                        <th>Product Name</th>
                                        <td>${loan.product_name}</td>
                                    </tr>


                                    <tr>
                                        <th>Loan Amount</th>
                                        <td>₱${parseFloat(loan.loan_amount || 0).toLocaleString()}</td>
                                    </tr>

                                    <tr>
                                        <th>Loan Terms</th>
                                        <td>${loan.loan_terms}</td>
                                    </tr>

                                
                                </table>
                                 <div class="mt-3">

                                    <label class="form-label">
                                        OTP Code
                                        <span class="text-danger">*</span>
                                    </label>

                                    <input
                                        id="swalLoanOtpCode"
                                        class="form-control">

                                </div>
                                <div class="mt-3">

                                    <label class="form-label">
                                        Reason for Void
                                        <span class="text-danger">*</span>
                                    </label>

                                    <textarea
                                        id="swalVoidReason"
                                        class="form-control"
                                        rows="4"
                                        placeholder="Enter the reason for voiding this schedule..."></textarea>

                                </div>

                            </div>

                        `,

                        showCancelButton: true,

                        confirmButtonText: "Void Loan",

                        confirmButtonColor: "#dc3545",

                        preConfirm: function () {

                            const voidReason = $("#swalVoidReason").val().trim();
                            const otpCode = $("#swalLoanOtpCode").val().trim();

                            if (!otpCode) {
                                Swal.showValidationMessage("Please enter the OTP code.");
                                return false;
                            }

                            if (!voidReason) {
                                Swal.showValidationMessage("Please enter a reason for voiding.");
                                return false;
                            }

                            return jsAddon.display.ajaxRequest({

                                url: validateLoanOtpApi,
                                type: "POST",
                                payload: {
                                    userid: userdata.userid,
                                    loan_id: loan.loan_id,
                                    request_type: "delete_loan",
                                    otp: otpCode
                                },
                                dataType: "json"

                            }).then(function(response){

                                if(response.isError){

                                    Swal.showValidationMessage(response.message);

                                    // Keep the modal open
                                    return false;

                                }

                                return jsAddon.display.ajaxRequest({

                                    url: loanApi,
                                    type: "DELETE",
                                    payload: JSON.stringify({
                                        loan_id: loan.loan_id,
                                        voidReason: voidReason
                                    }),
                                    dataType: "json"

                                });

                            }).then(function(response){

                                if(response.isError){

                                    Swal.showValidationMessage(response.message);

                                    // Keep the modal open
                                    return false;

                                }

                                return response;

                            });

                        }

                    }).then(function(result){

                        if(!result.isConfirmed){
                            return;
                        }

                        Swal.fire({

                            icon: "success",
                            title: "Success",
                            text: result.value.message,
                            timer: 1500,
                            showConfirmButton: false

                        });

                        borrowerView.funx.getLoans();

                    });

            });

            
            
          
          

        },

        // updateSchedule:function(){

        //     let payload = {

        //         loan_id:

        //             $("#loanId")
        //             .val(),

        //         loan_product_id:

        //             $("#loanProduct")
        //             .val(),

        //         loan_amount:

        //             $("#loanAmount")
        //             .val(),

        //         loan_terms:

        //             $("#loanTerms")
        //             .val(),

        //         approved_interest_rate:

        //             $("#approvedInterest")
        //             .val(),

        //         approved_processing_fee:

        //             $("#approvedProcessingFee")
        //             .val(),

        //         release_date:

        //             $("#releaseDate")
        //             .val()

        //     };

        //     Swal.fire({

        //         title:

        //             "Update Loan Schedule?",

        //         text:

        //             "The current schedule will be voided and a new schedule will be generated.",

        //         icon:

        //             "warning",

        //         showCancelButton:true,

        //         confirmButtonText:

        //             "Update",

        //         confirmButtonColor:

        //             "#0d6efd"

        //     }).then(

        //         function(result){

        //             if(!result.isConfirmed)
        //                 return;

        //             jsAddon.display.ajaxRequest({

        //                 url:

        //                     updateScheduleApi,

        //                 type:

        //                     "POST",

        //                 payload:

        //                     payload,

        //                 dataType:

        //                     "json"

        //             }).then(

        //                 function(response){

        //                     if(response.isError){

        //                         Swal.fire(

        //                             "Error",

        //                             response.message,

        //                             "error"

        //                         );

        //                         return;

        //                     }

        //                     Swal.fire({

        //                         icon:

        //                             "success",

        //                         title:

        //                             "Schedule Updated",

        //                         text:

        //                             response.message,

        //                         timer:1500,

        //                         showConfirmButton:false

        //                     });

        //                     borrowerView.funx
        //                         .loadSchedules(
        //                             payload.loan_id
        //                         );

        //                     loanPage.funx
        //                         .loadLoans();

        //                 }

        //             );

        //         }

        //     );

        // },

        datatable:()=>{

            if($.fn.DataTable.isDataTable(
                '#loanTable'
            )){

                $('#loanTable')
                .DataTable()
                .destroy();

            }

            $('#loanTable').DataTable({

                responsive:true,

                pageLength:10

            });

        },

        loadSchedules:(loanId)=>{

            let loan =
                borrowerView.loans.find(
                    x =>
                    x.loan_id == loanId
                );

            let html = '';

            $.each(
                loan.schedules,
                function(i,row){

                    let badge =
                        'secondary';

                    let status = row.status;

                    if(
                        row.status ==
                        'PAID'
                    ){
                        badge =
                            'success';
                    }

                    if(
                        row.status ==
                        'PARTIAL'
                    ){
                        badge =
                            'warning';
                    }

                    
                    if (row.loan_product_id == 3) {
                        const principalDue = parseFloat(row.principal_due) || 0;
                        const interestDue = parseFloat(row.interest_due) || 0;

                        const principalPaid = parseFloat(row.principal_paid) || 0;
                        const interestPaid = parseFloat(row.interest_paid) || 0;

                        if (principalDue > 0 && interestDue > 0) {

                            if (principalPaid == 0 && interestPaid == 0) {
                                status = "UNPAID";
                                badge = "danger";

                            } else if (
                                principalPaid < principalDue ||
                                interestPaid < interestDue
                            ) {
                                status = "PARTIAL";
                                badge = "warning";

                            } else {
                                status = "PAID";
                                badge = "success";
                            }

                        } else if (interestDue > 0) {

                            if (interestPaid == 0) {
                                status = "UNPAID";
                                badge = "danger";
                            } else if (interestPaid < interestDue) {
                                status = "PARTIAL";
                                badge = "warning";
                            } else {
                                status = "PAID";
                                badge = "success";
                            }

                        } else if (principalDue > 0) {

                            if (principalPaid == 0) {
                                status = "UNPAID";
                                badge = "danger";
                            } else if (principalPaid < principalDue) {
                                status = "PARTIAL";
                                badge = "warning";
                            } else {
                                status = "PAID";
                                badge = "success";
                            }
                        }
                    } else { 
                        if(
                            row.status ==
                            'UNPAID'
                        ){
                            badge =
                                'danger';
                        }
                    }
                    

                    html += `

                    <tr>

                        <td>

                            ${row.due_date}

                        </td>

                        <td>

                            ₱${parseFloat(
                                row.principal_due || 0
                            ).toLocaleString(
                                undefined,
                                {
                                    minimumFractionDigits:2
                                }
                            )}

                            <br>

                            <small class="text-success">

                                Paid:
                                ₱${parseFloat(
                                    row.principal_paid || 0
                                ).toLocaleString(
                                    undefined,
                                    {
                                        minimumFractionDigits:2
                                    }
                                )}

                            </small>

                        </td>

                        <td>

                            ₱${parseFloat(
                                row.interest_due || 0
                            ).toLocaleString(
                                undefined,
                                {
                                    minimumFractionDigits:2
                                }
                            )}

                            <br>

                            <small class="text-success">

                                Paid:
                                ₱${parseFloat(
                                    row.interest_paid || 0
                                ).toLocaleString(
                                    undefined,
                                    {
                                        minimumFractionDigits:2
                                    }
                                )}

                            </small>

                        </td>

                        <td>

                            ₱${parseFloat(
                                row.penalty_due || 0
                            ).toLocaleString(
                                undefined,
                                {
                                    minimumFractionDigits:2
                                }
                            )}

                            <br>

                            <small class="text-success">

                                Paid:
                                ₱${parseFloat(
                                    row.penalty_paid || 0
                                ).toLocaleString(
                                    undefined,
                                    {
                                        minimumFractionDigits:2
                                    }
                                )}

                            </small>

                        </td>

                        <td>
                            <strong>
                                ₱${Math.max(
                                    0,
                                    (parseFloat(row.interest_due) || 0) -
                                    (parseFloat(row.interest_paid) || 0)
                                ).toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2
                                })}
                            </strong>
                        </td>

                        <td>
                            <strong>
                                ₱${Math.max(
                                    0,
                                    (parseFloat(row.principal_due) || 0) -
                                    (parseFloat(row.principal_paid) || 0)
                                ).toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2
                                })}
                            </strong>
                        </td>

                        <td>

                            <span
                                class="badge bg-${badge}">

                                ${ status }

                            </span>

                        </td>

                        <td>

                            ${
                                row.principal_due > 0
                                    ? row.status != 'PAID'
                                        ? `
                                            <div class="d-flex gap-1">

                                            <button
                                                class="btn btn-success btn-sm"
                                                onclick="borrowerView.funx.collectPayment(${loanId}, ${row.schedule_id})">
                                                <i class="bi bi-cash"></i>
                                                Collect
                                            </button>

                                           

                                        </div>
                                        `
                                        : `
                                            <div class="d-flex gap-1">

                                            <span class="badge bg-success align-self-center">
                                                Paid
                                            </span>

                                        </div>
                                        `
                                    : `
                                        <span class="badge bg-secondary">-</span>
                                    `
                            }

                        </td>

                    </tr>

                    `;

                }
            );

            $("#scheduleBody")
                .html(html);

            new bootstrap.Tab(
                document.querySelector(
                    '[data-bs-target="#scheduleTab"]'
                )
            ).show();

        },

        loadPayments:(loanId)=>{

            let payments =
                borrowerView.allPayments.filter(
                    x =>
                        x.loan_id == loanId
                );

            let html = '';

            $.each(
                payments,
                function(i,row){

                    html += `

                    <tr>

                        <td>
                            ${row.or_number || '-'}
                        </td>

                        <td>
                            ${row.payment_date}
                        </td>

                        <td>
                            ₱${parseFloat(
                                row.principal_amount || 0
                            ).toLocaleString()}
                        </td>

                        <td>
                            ₱${parseFloat(
                                row.interest_amount || 0
                            ).toLocaleString()}
                        </td>

                        <td>
                            ₱${parseFloat(
                                row.penalty_amount || 0
                            ).toLocaleString()}
                        </td>

                        <td>
                            ₱${parseFloat(
                                row.total_amount || 0
                            ).toLocaleString()}
                        </td>

                        <td>
                            ${row.remarks || '-'}
                        </td>
                        <td>
                            <button
                                class="btn btn-info btn-sm"
                                onclick="borrowerView.funx.generateStatement(${row.payment_id})">
                                <i class="bi bi-file-earmark-text"></i>
                                Generate
                            </button>
                        </td>

                    </tr>

                    `;

                }
            );

            if(html === ''){

                html = `
                    <tr>
                        <td colspan="7" class="text-center">
                            No payments found
                        </td>
                    </tr>
                `;
            }

            $("#paymentBody")
                .html(html);

            new bootstrap.Tab(
                document.querySelector(
                    '[data-bs-target="#paymentTab"]'
                )
            ).show();

        },

        generateStatement: (paymentId) => {

            window.open(
                `${borrowerLoanPaymentAquisitionApi}?id=${paymentId}&type=payment`,
                '_blank'
            );

        },

        generateStatementSettlement: (
            settlementId,
            loanId,
            details
        ) => {

            const json =
                JSON.stringify(details);

            // Encode JSON to Base64
            const encodedDetails =
                btoa(
                    encodeURIComponent(json)
                        .replace(
                            /%([0-9A-F]{2})/g,
                            function (match, p1) {
                                return String.fromCharCode(
                                    parseInt(p1, 16)
                                );
                            }
                        )
                );


            const url =
                `${borrowerLoanPaymentAquisitionSettlementApi}` +
                `?settlement_id=${encodeURIComponent(settlementId)}` +
                `&loan_id=${encodeURIComponent(loanId)}` +
                `&details=${encodeURIComponent(encodedDetails)}`;


            console.log('PDF URL:', url);

            window.open(
                url,
                '_blank'
            );

        },

        generateMonthlyPaymentAcknowledgement: (payments,salary,currentMonth) => {
            console.log(`payments : ${payments}`)
            if (!payments || !payments.length) {
                window.open(
                    `${borrowerSalaryAcknowledgementApi}?salary=${encodeURIComponent(salary)}&currentMonth=${encodeURIComponent(currentMonth)}`,
                    '_blank'
                );
            }else{
                const json = JSON.stringify(payments);

                const encoded = btoa(
                    unescape(
                        encodeURIComponent(json)
                    )
                );

                window.open(
                    `${borrowerMonthlyPaymentAcknowledgementApi}?data=${encodeURIComponent(encoded)}`,
                    '_blank'
                );
            }

           

        },

        contract:(loanId)=>{

            window.open(`${borrowerLoanContractApi}?id=${loanId}`,'_blank')

        },
        addendum:(loanId)=>{

            window.open(`${borrowerLoanAddendumApi}?id=${loanId}`,'_blank')

        },

        collectPayment:(loanId,scheduleId)=>{

            let loan =
                borrowerView.loans.find(
                    x =>
                    x.loan_id == loanId
                );

            let schedule =
                loan.schedules.find(
                    x =>
                    x.schedule_id == scheduleId
                );

            let dueAmount =

                parseFloat(
                    schedule.principal_due
                )

                +

                parseFloat(
                    schedule.interest_due
                )

                +

                parseFloat(
                    schedule.penalty_due
                )

                -

                parseFloat(
                    schedule.principal_paid
                )

                -

                parseFloat(
                    schedule.interest_paid
                )

                -

                parseFloat(
                    schedule.penalty_paid
                );

            Swal.fire({

                title:'Collect Payment',

                width:700,

                html:`

                    <div class="text-start">

                        <div class="alert alert-info">

                            Due Date:
                            ${schedule.due_date}

                            <br>

                            Balance:
                            ₱${dueAmount.toLocaleString()}

                        </div>

                        <label>

                            Payment Date

                        </label>

                        <input
                            type="date"
                            id="payment_date"
                            class="form-control mb-3"
                            value="${new Date().toISOString().split('T')[0]}">

                        <label>

                            Amount

                        </label>

                        <input
                            type="number"
                            id="amount"
                            class="form-control mb-3"
                            value="${dueAmount}">

                        <label>

                            OR Number

                        </label>

                        <input
                            type="text"
                            id="or_number"
                            class="form-control mb-3">

                        <label>

                            Remarks

                        </label>

                        <textarea
                            id="remarks"
                            class="form-control">

                        </textarea>

                    </div>

                `,

                showCancelButton:true,

                confirmButtonText:'Save Payment',

                preConfirm:()=>{

                    return {

                        loan_id:
                            loanId,

                        schedule_id:
                            scheduleId,

                        payment_date:
                            $('#payment_date').val(),

                        amount:
                            $('#amount').val(),

                        or_number:
                            $('#or_number').val(),

                        remarks:
                            $('#remarks').val()

                    };

                }

            })
            .then((result)=>{

                if(result.isConfirmed){

                    borrowerView.funx.savePayment(
                        result.value
                    );

                }

            });

        },

        savePayment:(payload)=>{


            jsAddon.display.ajaxRequest({
                type:'POST',
                url: paymentApi,
                dataType:'json',
                payload: payload
            })
            .then( async (response)=>{

                if(response.isError){

                    Swal.fire({

                        icon:'error',

                        title:'Payment Failed',

                        text:response.message

                    });

                    return;
 
                }

                Swal.fire({

                    icon:'success',

                    title:'Payment Saved',

                    text:response.message

                });

                borrowerView.funx.getLoans().then(()=>{
                    borrowerView.funx.loadSchedules(payload.loan_id)
                })
                

            })
            .catch((xhr)=>{

                let message =
                    'Unable to save payment.';

                if(xhr.status == 404){

                    message =
                        'Payment API not found.';

                }else if(xhr.status == 500){

                    message =
                        'Internal Server Error.';

                }

                Swal.fire({

                    icon:'error',

                    title:'System Error',

                    text:message

                });

            });

        },

        addloan:(payload)=>{

            jsAddon.display.ajaxRequest({
                type:'POST',
                url: loanApi,
                dataType:'json',
                payload: payload
            })
            .then((response)=>{

                if(response.isError){

                    Swal.fire({

                        icon:'error',

                        title:'Loan Failed',

                        text:response.message

                    });

                    return;

                }

                Swal.fire({

                    icon:'success',

                    title:'Loan Saved',

                    text:response.message

                });
                $("#loanModal")
                .modal('hide');
                borrowerView.funx.getLoans()
                .then(() => {
                    borrowerView.funx.getPaymentReport();

                });

            })
            .catch((xhr)=>{

                let message =
                    'Unable to save loan.';

                if(xhr.status == 404){

                    message =
                        'Loan API not found.';

                }else if(xhr.status == 500){

                    message =
                        'Internal Server Error.';

                }

                Swal.fire({

                    icon:'error',

                    title:'System Error',

                    text:message

                });

            });

        },

        addYearlySettlement:(payload)=>{
            
            jsAddon.display.ajaxRequest({
                type:'POST',
                url: addYearlySettlementApi,
                dataType:'json',
                payload: payload
            })
            .then((response)=>{

                if(response.isError){

                    Swal.fire({

                        icon:'error',

                        title:'Loan Failed',

                        text:response.message

                    });

                    return;

                }

                Swal.fire({

                    icon:'success',

                    title:'Loan Saved',

                    text:response.message

                });

                borrowerView.funx.getLoans();
                borrowerView.funx.generateSchedule();
                $("#settlementLoanModal")
                .modal('hide');
            })
            .catch((xhr)=>{

                let message =
                    'Unable to save loan.';

                if(xhr.status == 404){

                    message =
                        'Loan API not found.';

                }else if(xhr.status == 500){

                    message =
                        'Internal Server Error.';

                }

                Swal.fire({

                    icon:'error',

                    title:'System Error',

                    text:message

                });

            });

        },

        buildBorrowerOptions:()=>{

            let options =
                `<option value="">
                    SELECT CO-MAKER
                </option>`;

            $.each(
                borrowerList,
                function(k,v){

                    let fullName =
                        `${v.lastname || ''},
                        ${v.firstname || ''}
                        ${v.middlename || ''}`;

                    options += `

                    <option

                        value="${v.borrower_id}"

                        data-name="${fullName}"

                        data-phone="${v.mobile || ''}"

                        data-address="${v.present_address || ''}">

                        ${fullName}

                    </option>

                    `;

                }
            );

            return options;

        },

        fillYears:() => {

            let currentYear = new Date().getFullYear();

            let html = '';

            for (let year = currentYear - 5; year <= currentYear + 15; year++) {

                html += `
                    <option
                        value="${year}"
                        ${year == currentYear ? 'selected' : ''}>
                        ${year}
                    </option>
                `;
            }

            $("#schedule_year").html(html);
        },
        calculateLoanSettlements: function (
            selectedYear,
            calendarStart,
            calendarEnd
        ){

            let settlements = [];

            $.each(
                borrowerView.loans,
                function(_, loan){

                    if(
                        Number(
                            loan.is_salary_deducted
                        ) !== 1
                    ){
                        return;
                    }

                    let totalDeficit = 0;

                    let cycleDue = 0;

                    let cyclePaid = 0;

                    let cycleUnpaid = 0;

                    let cycleSettled = 0;

                    let details = [];

                    $.each(
                        loan.schedules,
                        function(_, schedule){

                            let dueDate =
                                new Date(
                                    schedule.due_date
                                );

                            /*
                            |--------------------------------------------------------------------------
                            | PRODUCT 1
                            |--------------------------------------------------------------------------
                            */

                            if(
                                parseInt(
                                    loan.loan_product_id
                                ) === 1
                            ){

                                /*
                                |--------------------------------------------------------------------------
                                | ONLY INCLUDE SCHEDULES OF THE SELECTED YEAR
                                |--------------------------------------------------------------------------
                                */

                                let dueYear = dueDate.getFullYear();

                                if (dueYear !== selectedYear) {
                                    return;
                                }

                            }
                            else{

                                if(
                                    dueDate > calendarEnd
                                ){
                                    return;
                                }


                            }

                            let monthKey =

                                dueDate.getFullYear()

                                +

                                "-"

                                +

                                String(
                                    dueDate.getMonth()+1
                                ).padStart(2,"0");

                            /*
                            |--------------------------------------------------------------------------
                            | Salary
                            |--------------------------------------------------------------------------
                            */

                            let salary = 0;

                            let salaryRecord =
                                borrowerView.salary.find(
                                    function(s){

                                        let d =
                                            new Date(
                                                s.salary_month
                                            );

                                        return (

                                            d.getFullYear()

                                            +

                                            "-"

                                            +

                                            String(
                                                d.getMonth()+1
                                            ).padStart(2,"0")

                                        ) === monthKey;

                                    }
                                );

                            if(
                                salaryRecord
                            ){

                                salary =
                                    parseFloat(
                                        salaryRecord.gross_salary
                                    ) || 0;

                            }

                            /*
                            |--------------------------------------------------------------------------
                            | Due Amount
                            |--------------------------------------------------------------------------
                            */

                            let dueAmount = 0;

                            if(
                                parseInt(
                                    loan.loan_product_id
                                ) === 1
                            ){

                                dueAmount =
                                    parseFloat(
                                        loan.monthly_interest_deduction || 0
                                    );

                            }
                            else{

                                dueAmount =

                                    parseFloat(
                                        schedule.interest_due || 0
                                    )

                                    +

                                    parseFloat(
                                        schedule.penalty_due || 0
                                    );

                            }

                            /*
                            |--------------------------------------------------------------------------
                            | Payments
                            |--------------------------------------------------------------------------
                            */

                            let paid = 0;

                            $.each(
                                borrowerView.payments,
                                function(_, payment){

                                    if(

                                        parseInt(
                                            payment.loan_id
                                        ) ===

                                        parseInt(
                                            loan.loan_id
                                        )

                                        &&

                                        payment.payment_month ===
                                        monthKey

                                    ){

                                        paid +=
                                            parseFloat(
                                                payment.total_amount || 0
                                            );

                                    }

                                }
                            );

                            let unpaid =
                                Math.max(
                                    dueAmount - paid,
                                    0
                                );

                            /*
                            |--------------------------------------------------------------------------
                            | WHOLE CYCLE TOTALS
                            |--------------------------------------------------------------------------
                            */

                            cycleDue += dueAmount;

                            cyclePaid += paid;

                            cycleUnpaid += unpaid;

                            /*
                            |--------------------------------------------------------------------------
                            | No Salary
                            |--------------------------------------------------------------------------
                            */

                            if(
                                salary <= 0
                            ){

                                totalDeficit += unpaid;

                            }
                            else{

                                let remaining =
                                    Math.max(
                                        unpaid - salary,
                                        0
                                    );

                                totalDeficit +=
                                    remaining;

                                unpaid = remaining;

                            }

                            if(
                                unpaid > 0
                            ){

                                details.push({

                                    month:
                                        monthKey,

                                    due:
                                        dueAmount,

                                    paid:
                                        paid,

                                    unpaid:
                                        unpaid

                                });

                            }

                        }
                    );

                    /*
                    |--------------------------------------------------------------------------
                    | SHOW SETTLEMENT ONLY AFTER THE LOAN CYCLE HAS ENDED
                    |--------------------------------------------------------------------------
                    */

                    let canShowSettlement = true;


                    /*
                    |--------------------------------------------------------------------------
                    | PRODUCT 1 = YEARLY CYCLE
                    |--------------------------------------------------------------------------
                    */

                    if (
                        parseInt(loan.loan_product_id) === 1
                    ) {

                        let firstSchedule =
                            new Date(
                                loan.schedules[0].due_date
                            );


                        /*
                        |--------------------------------------------------------------------------
                        | Find the cycle end based on selected year
                        |
                        | Example:
                        | Start June 2025
                        |
                        | Cycle:
                        | June 2025 - May 2026
                        |--------------------------------------------------------------------------
                        */

                        let cycleEnd = new Date(
                            selectedYear + 1,
                            firstSchedule.getMonth() - 1,
                            1
                        );


                        canShowSettlement =
                            calendarEnd >= cycleEnd;


                    }
                    else {

                        let lastSchedule =
                            loan.schedules[
                                loan.schedules.length - 1
                            ];

                        let maturityDate =
                            new Date(
                                lastSchedule.due_date
                            );


                        let cycleEnd = new Date(
                            calendarEnd.getFullYear(),
                            calendarEnd.getMonth(),
                            1
                        );

                        let loanEnd = new Date(
                            maturityDate.getFullYear(),
                            maturityDate.getMonth(),
                            1
                        );


                        canShowSettlement =
                            cycleEnd >= loanEnd;

                    }

                    /*
                    |--------------------------------------------------------------------------
                    | Add Settlement
                    |--------------------------------------------------------------------------
                    */

                    /*
                    |--------------------------------------------------------------------------
                    | CHECK EXISTING SETTLEMENTS
                    |--------------------------------------------------------------------------
                    */

                    $.each(
                        borrowerView.settlements,
                        function(_, settlement){

                            if(!settlement.details){
                                return;
                            }

                            $.each(
                                settlement.details,
                                function(_, detail){

                                    if(
                                        parseInt(detail.loan_id) ===
                                        parseInt(loan.loan_id)
                                    ){

                                        cycleSettled +=
                                            parseFloat(
                                                detail.paid_amount || 0
                                            );

                                    }

                                }
                            );

                        }
                    );

                    let remainingDeficit =
                        Math.max(
                            cycleUnpaid - cycleSettled,
                            0
                        );

                    if (
                        remainingDeficit > 0 &&
                        canShowSettlement
                    ) {

                        settlements.push({

                            loan_id:
                                loan.loan_id,

                            loan_product_id:
                                loan.loan_product_id,

                            product_name:
                                loan.product_name,

                            total_due:
                                cycleDue,

                            total_paid:
                                cyclePaid,

                            total_unpaid:
                                cycleUnpaid,

                            total_settled:
                                cycleSettled,

                            remaining_deficit:
                                remainingDeficit,

                            details:
                                details

                        });

                    }

                }
            );

            return settlements;

        },
        generateSchedule:(isReload = false)=> {

            let selectedYear =
                parseInt($("#schedule_year").val());

            if(!isReload){

                borrowerView.funx.fetchSettlementDeficit({
                    borrower_id: borrowerId,
                    year: selectedYear
                });

                return;
            }

            let months = {};

            // Build all 12 months

            for (let m = 1; m <= 12; m++) {

                let date = new Date(
                    selectedYear,
                    m - 1,
                    1
                );

                let monthKey =
                    selectedYear +
                    "-" +
                    String(m).padStart(2, "0");

                months[monthKey] = {

                    month:
                        date.toLocaleDateString(
                            "en-US",
                            {
                                month: "long",
                                year: "numeric"
                            }
                        ),

                    loans: [],

                    total: 0

                };

            }
              
            // Populate schedules

            $.each(
                borrowerView.loans,
                function (_, loan) {

                    // Only include salary deducted loans

                    if (
                        Number(
                            loan.is_salary_deducted
                        ) !== 1
                    ) {
                        return;
                    }

                    $.each(
                        loan.schedules,
                        function (_, schedule) {

                            // Skip paid schedules

                            // if (
                            //     String(
                            //         schedule.status
                            //     ).toUpperCase() === 'PAID'
                            // ) {
                            //     return;
                            // }

                            /*
                            |--------------------------------------------------------------------------
                            | PRODUCT 1
                            | FIXED ₱4,000 MONTHLY DEDUCTION
                            |--------------------------------------------------------------------------
                            */

                            if (
                                parseInt(
                                    loan.loan_product_id
                                ) === 1 ||  parseInt(
                                    loan.loan_product_id
                                ) === 6 
                            ) {

                                let dueDate =
                                    new Date(
                                        schedule.due_date
                                    );

                                let targetYear =
                                    dueDate.getFullYear();

                                if (
                                    targetYear !==
                                    selectedYear
                                ) {
                                    return;
                                }

                                let monthlyDeduction =
                                parseFloat(
                                    loan.monthly_interest_deduction || 4000
                                );


                                let firstSchedule =
                                    loan.schedules[0];

                                let lastSchedule =
                                    loan.schedules[
                                        loan.schedules.length - 1
                                    ];

                                let startDate =
                                    new Date(
                                        firstSchedule.due_date
                                    );

                                let endDate =
                                    new Date(
                                        lastSchedule.due_date
                                    );

                                let startMonth =
                                    startDate.getMonth() + 1;

                                let endMonth =
                                    endDate.getMonth() + 1;

                                let monthStart = 1;
                                let monthEnd = 12;

                                if(
                                    startDate.getFullYear() ===
                                    targetYear
                                ){
                                    monthStart =
                                        startMonth;
                                }

                                if(
                                    endDate.getFullYear() ===
                                    targetYear
                                ){
                                    monthEnd =
                                        endMonth;
                                }

                                for (
                                    let month = monthStart;
                                    month <= monthEnd;
                                    month++
                                ) {

                                    let monthKey =

                                        targetYear +

                                        "-" +

                                        String(month)
                                        .padStart(2, "0");

                                    if (
                                        !months[monthKey]
                                    ) {
                                        continue;
                                    }

                                    months[monthKey]
                                    .loans
                                    .push({

                                        loan_id:
                                            loan.loan_id,

                                        loan_product_id:
                                            loan.loan_product_id,

                                        product_name:
                                            loan.product_name ||
                                            "Loan",

                                        amount:
                                            monthlyDeduction,

                                        status:
                                            schedule.status

                                    });

                                    months[monthKey]
                                    .total +=
                                        monthlyDeduction;

                                }

                                return;
                            }

                            /*
                            |--------------------------------------------------------------------------
                            | ALL OTHER PRODUCTS
                            |--------------------------------------------------------------------------
                            */

                            let dueDate =
                                new Date(
                                    schedule.due_date
                                );

                            let dueYear =
                                dueDate.getFullYear();

                            if (
                                dueYear !==
                                selectedYear
                            ) {
                                return;
                            }

                            let monthKey =

                                dueYear +

                                "-" +

                                String(
                                    dueDate.getMonth() + 1
                                ).padStart(2, "0");

                            let amount = 0;

                            // Product 5 uses monthly_interest_deduction
                            if (parseInt(loan.loan_product_id) === 5) {

                                amount = parseFloat(
                                    loan.monthly_interest_deduction || 0
                                );

                            }
                            // All other products use schedule amounts
                            else {

                                amount =
                                    parseFloat(schedule.principal_due || 0) +
                                    parseFloat(schedule.interest_due || 0) +
                                    parseFloat(schedule.penalty_due || 0);

                            }

                            months[monthKey]
                            .loans
                            .push({

                                loan_id:
                                    loan.loan_id,

                                loan_product_id:
                                    loan.loan_product_id,

                                product_name:
                                    loan.product_name ||
                                    "Loan",

                                amount:
                                    amount,

                                status:
                                    schedule.status

                            });

                            months[monthKey]
                            .total += amount;

                        });

                }
            );

            let html = '';

            $.each(
                months,
                function (
                    monthKey,
                    monthData
                ) {

                    let salary = 0;

                    let salaryRecord =
                        borrowerView.salary.find(
                            function (s) {

                                let salaryDate =
                                    new Date(
                                        s.salary_month
                                    );

                                let salaryMonthKey =

                                    salaryDate.getFullYear()

                                    +

                                    "-"

                                    +

                                    String(
                                        salaryDate.getMonth() + 1
                                    ).padStart(2, "0");

                                return (
                                    salaryMonthKey ===
                                    monthKey
                                );

                            }
                        );

                    if (salaryRecord) {

                        salary =
                            parseFloat(
                                salaryRecord.gross_salary
                            ) || 0;

                    }

                    
                    let payments =
                    borrowerView.payments.filter(
                        function(p){

                            let paymentMonth = p.payment_month;

                            return (
                                paymentMonth ===
                                monthKey
                            );

                        }
                    );

                let net =
                    salary -
                    monthData.total;


                    

                    let statusHtml = '';
                    let actionHtml = '';
                    let settlementDetails = [];

                    let today = new Date();

                    let currentMonth =
                        today.getFullYear() + "-" +
                        String(today.getMonth() + 1).padStart(2, "0");

                    let isDue =
                        monthKey <= currentMonth;
                        
                    if (salary <= 0) {


                        let settlement =
                            borrowerView.settlements.find(
                                x =>
                                    x.settlement_month === monthKey
                            );

                        if(settlement){

                            let badgeClass = 'bg-warning';

                            if(
                                settlement.status === 'SETTLED'
                            ){
                                badgeClass = 'bg-success';
                            }

                            if(
                                settlement.status === 'WAIVED'
                            ){
                                badgeClass = 'bg-secondary';
                            }

                            statusHtml = `
                                <span class="badge ${badgeClass}">
                                    ${settlement.status}
                                </span>
                            `;  
                            
                            let salaryDetails = (settlement.details || []).filter(function(detail) {
                                return String(detail.type || '').trim().toLowerCase() === 'salary';
                            });

                            let totalDue = 0;
                            let totalPaid = 0;

                            salaryDetails.forEach(function(detail) {
                                totalDue += parseFloat(detail.due_amount) || 0;
                                totalPaid += parseFloat(detail.paid_amount) || 0;
                            });

                            let outstandingBalance = Math.max(0, totalDue - totalPaid);

                            let allDetailsOutstanding = (settlement.details || []).reduce(function(total, detail) {
                                return total + Math.max(
                                    0,
                                    (parseFloat(detail.due_amount) || 0) -
                                    (parseFloat(detail.paid_amount) || 0)
                                );
                            }, 0);


                            if (salaryDetails.length > 0) {

                                actionHtml = `

                                    <div class="card border-success bg-light mt-3">
                                        <div class="card-body p-2">

                                            <div class="text-center">
                                                <i class="bi bi-check-circle-fill text-success"></i>
                                                <strong>SETTLEMENT RECORDED</strong>
                                            </div>

                                            <hr class="my-2">

                                            <div class="d-flex justify-content-between">
                                                <span>Deficit Amount</span>
                                                <strong>
                                                    ₱${parseFloat(settlement.deficit_amount || 0).toLocaleString(undefined, {
                                                        minimumFractionDigits: 2,
                                                        maximumFractionDigits: 2
                                                    })}
                                                </strong>
                                            </div>

                                            ${settlement.status === 'PARTIAL' ? `

                                                <div class="d-flex justify-content-between text-success">
                                                    <span>Partial</span>
                                                    <strong>
                                                        ₱${totalPaid.toLocaleString(undefined, {
                                                            minimumFractionDigits: 2,
                                                            maximumFractionDigits: 2
                                                        })}
                                                    </strong>
                                                </div>

                                                <div class="d-flex justify-content-between text-danger">
                                                    <span>Outstanding Balance</span>
                                                    <strong>
                                                        ₱${outstandingBalance.toLocaleString(undefined, {
                                                            minimumFractionDigits: 2,
                                                            maximumFractionDigits: 2
                                                        })}
                                                    </strong>
                                                </div>

                                            ` : ''}

                                            <div class="mt-3">
                                                <strong>Salary Settlement Details</strong>
                                                <hr class="my-2">
                                                ${renderSettlementDetails(salaryDetails)}
                                            </div>

                                            <div class="d-flex justify-content-between">
                                                <span>Status</span>
                                                <strong>${settlement.status}</strong>
                                            </div>

                                            <div class="mt-3 d-flex gap-2">

                                                <button
                                                    class="btn btn-outline-primary btn-sm flex-fill btn-view-settlement"
                                                    data-details='${JSON.stringify(salaryDetails)}'>
                                                    <i class="bi bi-eye"></i>
                                                    View Details
                                                </button>

                                                <button
                                                    class="btn btn-outline-success btn-sm flex-fill btn-print-settlement-acknowledgement"
                                                    data-details='${JSON.stringify(salaryDetails)}'>
                                                    <i class="bi bi-printer"></i>
                                                    Print Acknowledgement Settlement
                                                </button>

                                            </div>

                                        </div>
                                    </div>

                                `;

                            } else {

                                actionHtml = `

                                    <button
                                        class="btn btn-warning btn-sm btn-settle mt-3 w-100"
                                        data-month="${monthKey}"
                                        data-amount="${allDetailsOutstanding}"
                                        data-details='${JSON.stringify(settlement.details || [])}'>

                                        <i class="bi bi-wallet2"></i>
                                        SETTLE DEFICIT

                                    </button>

                                `;

                            }

                        }else{
                            

                            statusHtml = `
                                <span class="badge bg-secondary">
                                    NO SALARY
                                </span>
                            `;

                            if (isDue && monthData.total > 0) {

                                
                                /*
                                |--------------------------------------------------------------------------
                                | BUILD SETTLEMENT BREAKDOWN
                                |--------------------------------------------------------------------------
                                */

                                let settlementDetails = [];

                                let remainingSalary =
                                    salary;

                                $.each(
                                    monthData.loans,
                                    function(_,loan){

                                        let loanAmount =
                                            parseFloat(
                                                loan.amount || 0
                                            );

                                        /*
                                        |--------------------------------------------------------------------------
                                        | SALARY CAN COVER FULL LOAN
                                        |--------------------------------------------------------------------------
                                        */

                                        if(
                                            remainingSalary >=
                                            loanAmount
                                        ){

                                            settlementDetails.push({

                                            loan_id:
                                                loan.loan_id,

                                            loan_product_id:
                                                loan.loan_product_id,

                                            product_name:
                                                loan.product_name,

                                            due_amount:
                                                loanAmount,

                                            paid_amount:
                                                loanAmount,

                                            unpaid_amount:
                                                0,

                                            amount:
                                                0

                                        });

                                        remainingSalary -=
                                            loanAmount;

                                        return;
                                        }

                                        /*
                                        |--------------------------------------------------------------------------
                                        | PARTIAL PAYMENT
                                        |--------------------------------------------------------------------------
                                        */

                                        let paidAmount =
                                            Math.min(
                                                remainingSalary,
                                                loanAmount
                                            );

                                        let unpaidAmount =
                                            loanAmount -
                                            paidAmount;

                                        

                                        settlementDetails.push({

                                            loan_id:
                                                loan.loan_id,

                                            loan_product_id:
                                                loan.loan_product_id,

                                            product_name:
                                                loan.product_name,

                                            due_amount:
                                                loanAmount,

                                            paid_amount:
                                                paidAmount,

                                            unpaid_amount:
                                                unpaidAmount,

                                            amount:
                                                unpaidAmount

                                        });

                                        

                                        remainingSalary =
                                            Math.max(
                                                remainingSalary -
                                                loanAmount,
                                                0
                                            );

                                    }
                                );

                                statusHtml = `
                                    <span class="badge bg-danger">
                                        DEFICIT
                                    </span>
                                `;

                                actionHtml = `

                                    <div class="mt-2">

                                        <small class="text-muted">

                                            Settlement Breakdown

                                        </small>

                                `;

                                $.each(
                                    settlementDetails,
                                    function(_,detail){

                                        actionHtml += `

                                            <div class="d-flex justify-content-between small">

                                                <span>

                                                    ${detail.product_name}

                                                </span>

                                                <div class="small">

                                                Due:
                                                ₱${parseFloat(
                                                    detail.due_amount
                                                ).toLocaleString()}

                                                <br>

                                                Paid:
                                                ₱${parseFloat(
                                                    detail.paid_amount
                                                ).toLocaleString()}

                                                <br>

                                                Unpaid:
                                                ₱${parseFloat(
                                                    detail.unpaid_amount
                                                ).toLocaleString()}

                                            </div>

                                            </div>

                                        `;

                                    }
                                );

                                actionHtml += `

                                    </div>

                                    <button
                                        class="btn btn-warning btn-sm btn-settle mt-3 w-100"

                                        data-month="${monthKey}"

                                        data-amount="${Math.abs(net)}"

                                        data-details='${JSON.stringify(
                                            settlementDetails
                                        )}'>

                                        <i class="bi bi-wallet2"></i>

                                        SETTLE DEFICIT

                                    </button>

                                `;


                            }

                        }
                        

                    }
                    else if (net > 0) {

                        statusHtml = `
                            <span class="badge bg-success">
                                SUKLI
                            </span>
                        `;

                        let totalMonthPaid = 0;

                        $.each(
                            payments,
                            function(_,p){

                                totalMonthPaid +=
                                    parseFloat(
                                        p.total_amount || 0
                                    );

                            }
                        );

                        if(
                            totalMonthPaid >=
                            monthData.total
                        ){

                            actionHtml = `

                                <div class="alert alert-success text-center mt-3 mb-0">

                                    <i class="bi bi-check-circle-fill"></i>

                                    PAYMENT COMPLETED

                                </div>

                                <button
                                    class="btn btn-primary btn-sm btn-print-acknowledgement w-100 mt-3"

                                    data-payments='${JSON.stringify(payments)}'
                                    data-salary='${salary}'
                                    data-currentMonth='${currentMonth}'
                                >

                                    <i class="bi bi-printer"></i>   
                                    Print Acknowledgement

                                </button>

                            `;

                        }
                        else{

                            actionHtml = `

                                <button
                                    class="btn btn-success btn-sm btn-pay mt-3 w-100"

                                    data-month="${monthKey}"

                                    data-salaryid="${salaryRecord.salary_id}"

                                    data-loans='${JSON.stringify(
                                        monthData.loans
                                    )}'>
                                    <i class="bi bi-cash"></i>

                                    PAY

                                </button>

                            `;

                        }

                    }
                    else if (net < 0) {

                        let settlement =
                            borrowerView.settlements.find(
                                x =>
                                    x.settlement_month === monthKey
                            );

                        if(settlement){

                            let badgeClass = 'bg-warning';

                            if(
                                settlement.status === 'SETTLED'
                            ){
                                badgeClass = 'bg-success';
                            }

                            if(
                                settlement.status === 'WAIVED'
                            ){
                                badgeClass = 'bg-secondary';
                            }

                            statusHtml = `
                                <span class="badge ${badgeClass}">
                                    ${settlement.status}
                                </span>
                            `;

                            actionHtml = `

                                <div class="card border-success bg-light mt-3">

                                    <div class="card-body p-2">

                                        <div class="text-center">

                                            <i class="bi bi-check-circle-fill text-success"></i>

                                            <strong>

                                                SETTLEMENT RECORDED

                                            </strong>

                                        </div>

                                        <hr class="my-2">

                                        <div class="d-flex justify-content-between">

                                            <span>

                                                Deficit Amount

                                            </span>

                                            <strong>

                                                ₱${parseFloat(
                                                    settlement.deficit_amount || 0
                                                ).toLocaleString(
                                                    undefined,
                                                    {
                                                        minimumFractionDigits:2,
                                                        maximumFractionDigits:2
                                                    }
                                                )}

                                            </strong>

                                        </div>

                                        <div class="d-flex justify-content-between">

                                            <span>

                                                Status

                                            </span>

                                            <strong>

                                                ${settlement.status}

                                            </strong>
                                        </div>

                                        <div class="mt-3 d-flex gap-2">

                                            <button
                                                class="btn btn-outline-primary btn-sm flex-fill btn-view-settlement"
                                                data-details='${JSON.stringify(settlement.details || [])}'>

                                                <i class="bi bi-eye"></i>
                                                View Details

                                            </button>

                                            <button
                                                class="btn btn-outline-success btn-sm flex-fill btn-print-settlement-acknowledgement"
                                                data-details='${JSON.stringify(settlement.details || [])}'>

                                                <i class="bi bi-printer"></i>
                                                Print Acknowledgement Settlement

                                            </button>

                                        </div>

                                    </div>

                                </div>

                            `;

                        }else{

                            /*
                            |--------------------------------------------------------------------------
                            | BUILD SETTLEMENT BREAKDOWN
                            |--------------------------------------------------------------------------
                            */

                            let settlementDetails = [];

                            let remainingSalary =
                                salary;

                            $.each(
                                monthData.loans,
                                function(_,loan){

                                    let loanAmount =
                                        parseFloat(
                                            loan.amount || 0
                                        );

                                    /*
                                    |--------------------------------------------------------------------------
                                    | SALARY CAN COVER FULL LOAN
                                    |--------------------------------------------------------------------------
                                    */

                                    if(
                                        remainingSalary >=
                                        loanAmount
                                    ){

                                        settlementDetails.push({

                                        loan_id:
                                            loan.loan_id,

                                        loan_product_id:
                                            loan.loan_product_id,

                                        product_name:
                                            loan.product_name,

                                        due_amount:
                                            loanAmount,

                                        paid_amount:
                                            loanAmount,

                                        unpaid_amount:
                                            0,

                                        amount:
                                            0

                                    });

                                    remainingSalary -=
                                        loanAmount;

                                    return;
                                    }

                                    /*
                                    |--------------------------------------------------------------------------
                                    | PARTIAL PAYMENT
                                    |--------------------------------------------------------------------------
                                    */

                                    let paidAmount =
                                        Math.min(
                                            remainingSalary,
                                            loanAmount
                                        );

                                    let unpaidAmount =
                                        loanAmount -
                                        paidAmount;

                                    

                                    settlementDetails.push({

                                        loan_id:
                                            loan.loan_id,

                                        loan_product_id:
                                            loan.loan_product_id,

                                        product_name:
                                            loan.product_name,

                                        due_amount:
                                            loanAmount,

                                        paid_amount:
                                            paidAmount,

                                        unpaid_amount:
                                            unpaidAmount,

                                        amount:
                                            unpaidAmount

                                    });

                                    

                                    remainingSalary =
                                        Math.max(
                                            remainingSalary -
                                            loanAmount,
                                            0
                                        );

                                }
                            );

                            statusHtml = `
                                <span class="badge bg-danger">
                                    DEFICIT
                                </span>
                            `;

                            actionHtml = `

                                <div class="mt-2">

                                    <small class="text-muted">

                                        Settlement Breakdown

                                    </small>

                            `;

                            $.each(
                                settlementDetails,
                                function(_,detail){

                                    actionHtml += `

                                        <div class="d-flex justify-content-between small">

                                            <span>

                                                ${detail.product_name}

                                            </span>

                                            <div class="small">

                                            Due:
                                            ₱${parseFloat(
                                                detail.due_amount
                                            ).toLocaleString()}

                                            <br>

                                            Paid:
                                            ₱${parseFloat(
                                                detail.paid_amount
                                            ).toLocaleString()}

                                            <br>

                                            Unpaid:
                                            ₱${parseFloat(
                                                detail.unpaid_amount
                                            ).toLocaleString()}

                                        </div>

                                        </div>

                                    `;

                                }
                            );

                            actionHtml += `

                                </div>

                                <button
                                    class="btn btn-warning btn-sm btn-settle mt-3 w-100"

                                    data-month="${monthKey}"

                                    data-amount="${Math.abs(net)}"

                                    data-details='${JSON.stringify(
                                        settlementDetails
                                    )}'>

                                    <i class="bi bi-wallet2"></i>

                                    SETTLE DEFICIT

                                </button>

                            `;

                        }

                    }
                    else {
                        
                        statusHtml = `
                            <span class="badge bg-primary">
                                BALANCED
                            </span>
                        `;

                         let totalMonthPaid = 0;

                        $.each(
                            payments,
                            function(_,p){

                                totalMonthPaid +=
                                    parseFloat(
                                        p.total_amount || 0
                                    );

                            }
                        );

                        if(
                            totalMonthPaid >=
                            monthData.total
                        ){

                            actionHtml = `

                                <div class="alert alert-success text-center mt-3 mb-0">

                                    <i class="bi bi-check-circle-fill"></i>

                                    PAYMENT COMPLETED

                                </div>
                                


                            `;

                        }
                        else{

                            actionHtml = `

                                <button
                                    class="btn btn-success btn-sm btn-pay mt-3 w-100"

                                    data-month="${monthKey}"

                                    data-salaryid="${salaryRecord.salary_id}"

                                    data-loans='${JSON.stringify(
                                        monthData.loans
                                    )}'>
                                    <i class="bi bi-cash"></i>

                                    PAY

                                </button>

                            `;

                        }

                    }

                    html += `

                        <div class="col-lg-4 col-md-6 mb-4">

                            <div class="card h-100 shadow-sm">

                                <div class="card-header text-center">

                                    <strong>

                                        ${monthData.month}

                                    </strong>

                                </div>

                                <div class="card-body">

                    `;

                    if (
                        monthData.loans.length > 0
                    ) {

                       $.each(
                        monthData.loans,
                        function (_, loan) {

                            let loanPayments =
                                payments.filter(
                                    p =>
                                        parseInt(
                                            p.loan_id
                                        ) ===
                                        parseInt(
                                            loan.loan_id
                                        )
                                );

                            let totalPaid = 0;

                            $.each(
                                loanPayments,
                                function(_,p){

                                    totalPaid +=
                                        parseFloat(
                                            p.total_amount || 0
                                        );

                                }
                            );

                            let statusBadge = '';

                            if(
                                totalPaid >=
                                parseFloat(
                                    loan.amount || 0
                                )
                            ){

                                statusBadge = `
                                    <span class="badge bg-success ms-1">
                                        PAID
                                    </span>
                                `;

                            }
                            else if(
                                totalPaid > 0
                            ){

                                statusBadge = `
                                    <span class="badge bg-warning text-dark ms-1">
                                        LACKING
                                    </span>
                                `;

                            }

                            html += `

                                <div class="d-flex justify-content-between mb-1">

                                    <span>

                                        ${loan.product_name}

                                        ${statusBadge}

                                    </span>

                                    <span>

                                        ₱${parseFloat(
                                            loan.amount || 0
                                        ).toLocaleString(
                                            undefined,
                                            {
                                                minimumFractionDigits:2,
                                                maximumFractionDigits:2
                                            }
                                        )}

                                    </span>

                                </div>

                            `;

                        }
                    );

                    }
                    else {

                        html += `

                            <div class="text-muted text-center">

                                No Deductions

                            </div>

                        `;

                    }

                        if(
                            payments.length > 0
                        ){

                            html += `

                                <hr>

                                <h6 class="text-success">

                                    <i class="bi bi-cash-stack"></i>

                                    Payments

                                </h6>

                            `;

                            $.each(
                                payments,
                                function(_,payment){

                                    html += `

                                        <div class="d-flex justify-content-between">

                                            <span>

                                                ${payment.product_name}

                                                <small class="text-muted">

                                                    (${payment.payment_type})

                                                </small>

                                            </span>

                                            <strong
                                                class="text-success">

                                                ₱${parseFloat(
                                                    payment.total_amount || 0
                                                ).toLocaleString(
                                                    undefined,
                                                    {
                                                        minimumFractionDigits:2,
                                                        maximumFractionDigits:2
                                                    }
                                                )}

                                            </strong>

                                        </div>

                                    `;

                                }
                            );

                        }

                    html += `

                        <hr>

                        <div class="d-flex justify-content-between">

                            <strong>

                                Total Deduction

                            </strong>

                            <strong>

                                ₱${monthData.total.toLocaleString(
                                    undefined,
                                    {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2
                                    }
                                )}

                            </strong>

                        </div>

                        <div class="d-flex justify-content-between">

                            <strong>

                                Salary

                            </strong>

                            <strong>

                                ₱${salary.toLocaleString(
                                    undefined,
                                    {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2
                                    }
                                )}

                            </strong>

                        </div>

                        <hr>

                        <div class="d-flex justify-content-between align-items-center">

                            <strong>

                                ${statusHtml}

                            </strong>

                            <strong class="${
                                salary <= 0
                                    ? 'text-secondary'
                                    : net >= 0
                                        ? 'text-success'
                                        : 'text-danger'
                            }">

                                ₱${Math.abs(net).toLocaleString(
                                    undefined,
                                    {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2
                                    }
                                )}

                            </strong>

                        </div>

                        ${actionHtml}

                    </div>

                </div>

            </div>

                    `;

                });
            
            let totalBonusSettlement = 0;
            let bonusHtml = '';
    

            let settlementHtml = '';
        
            let settlementData = borrowerView.settlementDeficit;

            let yearlyDeficit = 0;

            if(settlementData){

                yearlyDeficit =
                    parseFloat(
                        settlementData.total_deficit || 0
                    );

            }
            

            bonusHtml = `

                <div class="card mb-4 border-primary">

                    <div class="card-header">

                        <strong>

                            Bonus / Incentive Collections

                        </strong>

                    </div>

                    <div class="card-body">

            `;

            
            let hasBonus = false;

            $.each(borrowerView.loans, function (_, loan) {

                if (!loan.bonus_deductions || loan.bonus_deductions.length === 0) {
                    return;
                }

                hasBonus = true;

                // Loan title only
                bonusHtml += `

                    <div class="mt-3 mb-2">

                        <h6 class="fw-bold text-primary">

                            ${loan.product_name}

                        </h6>

                        <hr>

                    </div>

                `;

                $.each(loan.bonus_deductions, function (_, bonus) {

                    // Copy the values from your original bonusCollections
                    bonus.loan_id = loan.loan_id;
                    bonus.expected_amount = parseFloat(
                        bonus.expected_amount || bonus.amount || 0
                    );

                    let statusBadge = '';
                    let actionButton = '';
                
                    

                    bonus.loan_id = loan.loan_id;

                    let deductionAmount = parseFloat(
                        bonus.expected_amount || bonus.amount || 0
                    );

                    let matchingIncentive = (borrowerView.incentives || []).find(incentive => {

                        let incentiveYear = String(
                            incentive.incentive_month || ''
                        ).substring(0, 4);

                        let typeMatches =
                            String(incentive.incentive_type_id) ===
                            String(bonus.bonus_deduction_id);

                        return (
                            incentiveYear === String(selectedYear) &&
                            typeMatches
                        );
                    });

                    let creditedAmount = matchingIncentive
                        ? parseFloat(matchingIncentive.incentive_amount || 0)
                        : 0;

                    let incentiveStatus = matchingIncentive
                        ? String(matchingIncentive.status || '').toUpperCase()
                        : '';

                    /*
                    |--------------------------------------------------------------------------
                    | ALREADY PAID
                    |--------------------------------------------------------------------------
                    */

                    if (incentiveStatus === 'PAID') {

                        statusBadge = `
                            <span class="badge bg-success">
                                PAID
                            </span>
                        `;

                        actionButton = '';

                    }

                    /*
                    |--------------------------------------------------------------------------
                    | CREDITED AMOUNT IS ENOUGH
                    |--------------------------------------------------------------------------
                    */

                    else if (
                        incentiveStatus === 'PENDING' &&
                        creditedAmount >= deductionAmount
                    ) {

                        statusBadge = `
                           <span class="badge bg-success mb-2">
                                CREDITED
                            </span>

                            <div class="small text-start">

                                <div class="d-flex justify-content-between">
                                    <span class="text-muted">Credited Amount:</span>
                                    <strong class="text-success">
                                        ₱${creditedAmount.toLocaleString(undefined, {
                                            minimumFractionDigits: 2,
                                            maximumFractionDigits: 2
                                        })}
                                    </strong>
                                </div>

                                <div class="d-flex justify-content-between">
                                    <span class="text-muted">Deduction Amount:</span>
                                    <strong>
                                        ₱${deductionAmount.toLocaleString(undefined, {
                                            minimumFractionDigits: 2,
                                            maximumFractionDigits: 2
                                        })}
                                    </strong>
                                </div>

                                <div class="d-flex justify-content-between">
                                    <span class="text-muted">Excess / Sukli:</span>
                                    <strong class="text-primary">
                                        ₱${(creditedAmount - deductionAmount).toLocaleString(undefined, {
                                            minimumFractionDigits: 2,
                                            maximumFractionDigits: 2
                                        })}
                                    </strong>
                                </div>

                            </div>
                        `;

                        actionButton = `
                            <button
                                type="button"
                                class="btn btn-success btn-sm btn-pay-incentive"

                                data-incentive-id="${matchingIncentive.incentive_id}"
                                data-borrower-id="${matchingIncentive.borrower_id}"
                                data-loan-id="${loan.loan_id}"
                                data-bonus-deduction-id="${bonus.bonus_deduction_id}"
                                data-credited-amount="${creditedAmount}"
                                data-deduction-amount="${deductionAmount}"
                                data-type="${bonus.deduction_type}"
                                data-month="${matchingIncentive.incentive_month}">

                                <i class="bi bi-cash"></i>
                                PAY NOW

                            </button>
                        `;

                    }

                    /*
                    |--------------------------------------------------------------------------
                    | CREDITED AMOUNT IS NOT ENOUGH
                    |--------------------------------------------------------------------------
                    */

                    else if (
                        incentiveStatus === 'PENDING' &&
                        creditedAmount < deductionAmount
                    ) {

                        statusBadge = `
                            <span class="badge bg-danger mb-2">
                                INSUFFICIENT CREDIT
                            </span>

                            <div class="small text-start">

                                <div class="d-flex justify-content-between">
                                    <span class="text-muted">Credited Amount:</span>
                                    <strong class="text-success">
                                        ₱${creditedAmount.toLocaleString(undefined, {
                                            minimumFractionDigits: 2,
                                            maximumFractionDigits: 2
                                        })}
                                    </strong>
                                </div>

                                <div class="d-flex justify-content-between">
                                    <span class="text-muted">Required Amount:</span>
                                    <strong>
                                        ₱${deductionAmount.toLocaleString(undefined, {
                                            minimumFractionDigits: 2,
                                            maximumFractionDigits: 2
                                        })}
                                    </strong>
                                </div>

                                <div class="d-flex justify-content-between">
                                    <span class="text-muted">Shortage:</span>
                                    <strong class="text-danger">
                                        ₱${(deductionAmount - creditedAmount).toLocaleString(undefined, {
                                            minimumFractionDigits: 2,
                                            maximumFractionDigits: 2
                                        })}
                                    </strong>
                                </div>

                            </div>
                        `;

                        actionButton = `
                            <button
                                class="btn btn-warning btn-sm btn-settle-bonus"
                                data-loan-id="${loan.loan_id}"
                                data-bonus-deduction-id="${bonus.bonus_deduction_id}"
                                data-type="${bonus.deduction_type}"
                                data-payment-amount="${creditedAmount}"
                                data-amount="${deductionAmount - creditedAmount}">

                                <i class="bi bi-wallet2"></i>
                                ADD TO SETTLEMENT

                            </button>
                        `;

                    }

                    /*
                    |--------------------------------------------------------------------------
                    | NO INCENTIVE
                    |--------------------------------------------------------------------------
                    */

                    else {

                        if (bonus.settlement_id) {

                            statusBadge = `
                                <span class="badge bg-info">
                                    ADDED TO SETTLEMENT
                                </span>
                            `;

                            actionButton = `
                                <button
                                    class="btn btn-primary btn-sm btn-view-settlement"
                                    data-settlement-id="${bonus.settlement_id}">

                                    <i class="bi bi-eye"></i>
                                    VIEW SETTLEMENT

                                </button>
                            `;

                        } else {

                            statusBadge = `
                                <span class="badge bg-secondary">
                                    NO BENEFIT CREDITED
                                </span>
                            `;

                            actionButton = `
                                <button
                                    class="btn btn-warning btn-sm btn-settle-bonus"
                                    data-loan-id="${loan.loan_id}"
                                    data-bonus-deduction-id="${bonus.bonus_deduction_id}"
                                    data-type="${bonus.deduction_type}"
                                    data-amount="${deductionAmount}">

                                    <i class="bi bi-wallet2"></i>
                                    ADD TO SETTLEMENT

                                </button>
                            `;

                        }

                    }

                    // Keep the existing bonus row HTML below this logic.
                    bonus.expected_amount = deductionAmount;


                    bonusHtml += `

                        <div class="row border-bottom py-2 align-items-center">

                            <div class="col-md-3">
                                <strong>${bonus.deduction_type}</strong>
                            </div>

                            <div class="col-md-3">
                                ₱${parseFloat(
                                    bonus.expected_amount || 0
                                ).toLocaleString(undefined,{
                                    minimumFractionDigits:2,
                                    maximumFractionDigits:2
                                })}
                            </div>

                            <div class="col-md-3">
                                ${statusBadge}
                            </div>

                            <div class="col-md-3 text-end">
                                ${actionButton}
                            </div>

                        </div>

                    `;

                });

            });


            

           if (!hasBonus) {

                bonusHtml += `
                    <div class="text-muted py-3">
                        No bonus deductions or credited incentives found
                        for ${selectedYear}.
                    </div>
                `;

            }

            /*
            |--------------------------------------------------------------------------
            | BORROWER INCENTIVES - SELECTED YEAR
            |--------------------------------------------------------------------------
            */

            let yearIncentives = (borrowerView.incentives || []).filter(incentive => {

                let incentiveMonth = String(
                    incentive.incentive_month || ''
                );

                let match = incentiveMonth.match(/\d{4}/);

                return match && parseInt(match[0]) === selectedYear;

            });

            console.log("ALL BORROWER INCENTIVES:", borrowerView.incentives);
            console.log("SELECTED YEAR:", selectedYear);
            console.log("FILTERED INCENTIVES:", yearIncentives);


          


            

            if(yearlyDeficit > 0){

                console.log("Settlement Data", settlementData);
                console.log("Yearly Deficit", yearlyDeficit);
                console.log("Settlement Details", settlementData.details);

                let loanHtml = '';
                
                $.each(settlementData.details, function (loanId, loan) {

                    let info = loan.info;

                    let remainingBalance = 0;

                    $.each(loan.details, function (_, detail) {

                        remainingBalance += Math.max(
                            0,
                            parseFloat(detail.due_amount || 0) -
                            parseFloat(detail.paid_amount || 0)
                        );

                    });

                    // Don't display if fully paid
                    if (remainingBalance <= 0) {
                        return true; // continue to the next loan
                    }

                    loanHtml += `

                    <div class="card border-warning mb-3">

                        <div class="card-body">

                            <h5>${info.product_name}</h5>

                            <div class="row">

                                <div class="col-md-4">

                                    Cycle Deficit

                                    <h5 class="text-danger">
                                        ₱${parseFloat(info.cycle_deficit || 0).toLocaleString()}
                                    </h5>

                                </div>

                                <div class="col-md-4">

                                    Remaining Balance

                                    <h5>
                                        ₱${remainingBalance.toLocaleString()}
                                    </h5>

                                </div>

                                <div class="col-md-4 text-end">

                                    <button
                                        class="btn btn-warning btn-settle-loan"
                                        data-loan-id="${loanId}"
                                        data-product-id="${info.loan_product_id}"
                                        data-year="${selectedYear}"
                                        data-total_deficit="${remainingBalance}"
                                        data-info='${JSON.stringify(info)}'
                                        data-details='${JSON.stringify(loan.details)}'>

                                        <i class="bi bi-wallet2"></i>

                                        SETTLE RECEIVABLE

                                    </button>

                                </div>

                            </div>

                        </div>

                    </div>

                    `;

                });

                settlementHtml = `

                    <div class="col-12">

                        <div class="card border-warning shadow-lg">

                            <div class="card-body">

                                <h4>

                                    Yearly Unpaid Summary

                                </h4>

                                ${loanHtml}

                            </div>

                        </div>

                    </div>

                `;

            }

            bonusHtml += `

                    </div>

                </div>

            `;

            $("#scheduleContainer")
            .html(
                html +
                bonusHtml +
                settlementHtml
            );

            

        },

        fetchSettlementDeficit:(payload)=>{

            return jsAddon.display.ajaxRequest({
                type:'GET',
                url: borrowerGetSettlementDeficitApi,
                payload: payload,
                dataType:'json'
            })
            .then((response)=>{

                if(response.isError){

                    Swal.fire({
                        icon:'error',
                        title:'Error',
                        text:response.message
                    });

                    return $.Deferred().reject().promise();
                }

                borrowerView.settlementDeficit = response;

                borrowerView.funx.generateSchedule(true);


            });

        },

        renderSchedule :(schedule) => {

            let html = '';

            $.each(schedule, function (monthKey, monthData) {

                html += `
                    <div class="col-md-4 mb-4">

                        <div class="card h-100">

                            <div class="card-body">

                                <h5 class="text-center mb-4">
                                    ${monthData.month}
                                </h5>
                `;

                $.each(
                monthData.loans,
                function (_, loan) {

                    let loanPayments =
                        payments.filter(
                            p =>
                                parseInt(
                                    p.loan_id
                                ) ===
                                parseInt(
                                    loan.loan_id
                                )
                        );

                    let totalPaid = 0;

                    $.each(
                        loanPayments,
                        function(_,payment){

                            totalPaid +=
                                parseFloat(
                                    payment.total_amount || 0
                                );

                        }
                    );

                    html += `

                        <div class="d-flex justify-content-between mb-1">

                            <span>

                                ${loan.product_name}

                            </span>

                            <span>

                                ₱${parseFloat(
                                    loan.amount || 0
                                ).toLocaleString(
                                    undefined,
                                    {
                                        minimumFractionDigits:2,
                                        maximumFractionDigits:2
                                    }
                                )}

                            </span>

                        </div>

                    `;

                }
            );

                html += `
                            </div>

                        </div>

                    </div>
                `;
            });

            $("#scheduleContainer").html(html);
        },

        openSettlementLoan:(loanId, deficitAmount, details = [], info = {})=>{
            borrowerView.settlemenDetailsData = details;

            borrowerView.settlementLoanInfo = info;
            $("#settlement_amount")
                .val(deficitAmount);

            $("#settlementAmountLabel")
                .html(
                    "₱" +
                    parseFloat(deficitAmount)
                    .toLocaleString(
                        undefined,
                        {
                            minimumFractionDigits:2
                        }
                    )
                );

            $("#btnViewSettlementDetails").remove();

            $("#settlementAmountLabel")
                .closest(".modal-body")
                .prepend(`

                    <div class="mb-3 text-end">

                        <button
                            type="button"
                            class="btn btn-outline-primary btn-sm"
                            id="btnViewSettlementDetails">

                            <i class="bi bi-eye"></i>

                            View Settlement Details

                        </button>

                    </div>

                `);


            $("#settlement_remarks")
            .val(
                "Settlement for outstanding deficit"
            );

            let html = '';

            $.each(
                borrowerView.loanProducts,
                function(k,v){

                    if(
                        parseInt(
                            v.loan_product_id
                        ) !== 2
                    ){
                        return;
                    }

                    html += `

                        <div class="col-lg-4 mb-4">

                            <div

                                class="card settlement-product-card h-100 border-0 shadow-sm"

                                data-loan-product-id="${v.loan_product_id}"

                                data-interest-rate="${v.interest_rate}"

                                data-penalty-rate="${v.penalty_rate}"

                                data-max-term="${v.max_term}"

                                data-min-amount="${v.min_amount}"

                                data-max-amount="${v.max_amount}">

                                <div class="card-body">

                                    <div class="d-flex justify-content-between">

                                        <h5>

                                            ${v.product_name}

                                        </h5>

                                        <span
                                            class="badge bg-primary">

                                            ${v.interest_rate}%

                                        </span>

                                    </div>

                                    <p class="text-muted small">

                                        ${v.description || ''}

                                    </p>

                                    <hr>

                                    <div class="row text-center">

                                        <div class="col-6">

                                            <small>

                                                Min Amount

                                            </small>

                                            <h6>

                                                ₱${parseFloat(
                                                    v.min_amount || 0
                                                ).toLocaleString()}

                                            </h6>

                                        </div>

                                        <div class="col-6">

                                            <small>

                                                Max Amount

                                            </small>

                                            <h6>

                                                ₱${parseFloat(
                                                    v.max_amount || 0
                                                ).toLocaleString()}

                                            </h6>

                                        </div>

                                    </div>

                                    <hr>

                                    <div>

                                        <i class="bi bi-clock"></i>

                                        Max Term:
                                        ${v.max_term} Months

                                    </div>

                                    <div>

                                        <i class="bi bi-percent"></i>

                                        Penalty:
                                        ${v.penalty_rate}%

                                    </div>

                                </div>

                            </div>

                        </div>

                    `;

                }
            );

            $("#settlementProductCards")
                .html(html);

            $("#settlementLoanModal")
                .modal('show');

        },

        addSettlement:(month,amount,details)=>{

            let payload = {

                borrower_id:borrowerId,

                settlement_month:
                    month,

                deficit_amount:
                    amount,

                remarks:
                    'MONTHLY DEFICIT',

                details:details

            };

            console.log(payload);

            jsAddon.display.ajaxRequest({

                type:'POST',

                url:settlementApi,

                payload:payload,

                dataType:
                    'json'

            })
            .then( async (response)=>{

                if(
                    response.isError
                ){

                    Swal.fire({

                        icon:'error',

                        title:'Error',

                        text:
                            response.message

                    });

                    return;

                }

                Swal.fire({

                    icon:'success',

                    title:'Success',

                    text:
                        response.message

                });
                await borrowerView.funx.getPaymentReport();
                borrowerView.funx.generateSchedule();

            });

        },
        addBonusSettlement:(payload)=>{

            jsAddon.display.ajaxRequest({

                url:
                    addBonusSettlementApi,

                type:
                    'POST',

                payload:
                    payload,

                dataType:
                    'json'

            }).then((response)=>{

                if(
                    response.isError
                ){

                    Swal.fire(

                        'Error',

                        response.message,

                        'error'

                    );

                    return;

                }

                Swal.fire({

                    icon:
                        'success',

                    title:
                        'Success',

                    text:
                        response.message,

                    timer:
                        2000,

                    showConfirmButton:
                        false

                }).then(async ()=>{
                    await borrowerView.funx.getPaymentReport();
                    borrowerView.funx.generateSchedule();

                });

            });

        },
        addSalaryPayment:(payload)=>{
            

            console.log(payload);

            jsAddon.display.ajaxRequest({

                type:'POST',

                url:paymentReportPayApi,

                payload:payload,

                dataType:
                    'json'

            })
            .then( async (response)=>{

                if(
                    response.isError
                ){

                    Swal.fire({

                        icon:'error',

                        title:'Error',

                        text:
                            response.message

                    });

                    return;

                }

                Swal.fire({

                    icon:'success',

                    title:'Success',

                    text:
                        response.message

                });
                await borrowerView.funx.getPaymentReport();
                borrowerView.funx.generateSchedule();

            });

        },

        getBonusCollections:()=>{

            $.ajax({

                url:getBonusCollectionsApi +
                    borrowerView.borrowerId,

                type:'GET',

                dataType:'json',

                success:function(response){

                    borrowerView.bonusCollections =
                        response.data || [];

                }

            });

        },

        payBonusCollection:(collectionId)=>{

            jsAddon.display.ajaxRequest({
                url:payBonusCollectionApi,
                type:'POST',
                payload:{
                    collection_id:
                        collectionId
                },
                dataType:'json',
            })
            .then(async (response)=>{

                if(response.isError){

                    Swal.fire({

                        icon:'error',

                        title:'Payment Failed',

                        text:response.message

                    });

                    return;

                }

                Swal.fire({

                    icon:'success',

                    title:'Payment Saved',

                    text:response.message

                });

                await borrowerView.funx.getPaymentReport();
                borrowerView.funx.generateSchedule();
            })
            .catch((xhr)=>{

                let message =
                    'Unable to save payment.';

                if(xhr.status == 404){

                    message =
                        'Payment API not found.';

                }else if(xhr.status == 500){

                    message =
                        'Internal Server Error.';

                }

                Swal.fire({

                    icon:'error',

                    title:'System Error',

                    text:message

                });

            });

        },

        viewBonusDetails:(collectionId)=>{

            jsAddon.display.ajaxRequest({

                url:getBonusPaymentDetailsApi,

                type:'GET',

                payload:{
                    collection_id:
                        collectionId
                },

                dataType:'json',

            }).then((response)=>{

                if(
                    response.isError
                ){

                    Swal.fire(
                        'Error',
                        response.message,
                        'error'
                    );

                    return;
                }

                let totalApplied = 0;

                $.each(
                    response.data,
                    function(_,row){

                        totalApplied +=
                            parseFloat(
                                row.total_amount || 0
                            );

                    }
                );

                let creditedAmount =
                    parseFloat(
                        response.credited_amount || 0
                    );

                let deductionAmount =
                    parseFloat(
                        response.deduction_amount || totalApplied
                    );

                let sukli =
                    Math.max(
                        0,
                        creditedAmount -
                        deductionAmount
                    );

                let html = `

                    <div class="card mb-3 border-primary">

                        <div class="card-body">

                            <div class="d-flex justify-content-between mb-2">

                                <strong>

                                    Credited Benefit

                                </strong>

                                <strong>

                                    ₱${creditedAmount.toLocaleString(
                                        undefined,
                                        {
                                            minimumFractionDigits:2,
                                            maximumFractionDigits:2
                                        }
                                    )}

                                </strong>

                            </div>

                            <div class="d-flex justify-content-between mb-2">

                                <strong>

                                    ${response.collection_type || 'Bonus'} Payment

                                </strong>

                                <strong class="text-success">

                                    ₱${deductionAmount.toLocaleString(
                                        undefined,
                                        {
                                            minimumFractionDigits:2,
                                            maximumFractionDigits:2
                                        }
                                    )}

                                </strong>

                            </div>

                            <div class="d-flex justify-content-between">

                                <strong>

                                    Sukli

                                </strong>

                                <strong class="text-primary">

                                    ₱${sukli.toLocaleString(
                                        undefined,
                                        {
                                            minimumFractionDigits:2,
                                            maximumFractionDigits:2
                                        }
                                    )}

                                </strong>

                            </div>

                        </div>

                    </div>

                `;

                $.each(
                    response.data,
                    function(_,row){

                        html += `

                            <div class="card mb-2">

                                <div class="card-body">

                                    <div class="d-flex justify-content-between">

                                        <strong>

                                            ${row.product_name}

                                        </strong>

                                        <span>

                                            ${row.payment_date}

                                        </span>

                                    </div>

                                    <hr>

                                    <div class="row">

                                        <div class="col-md-4">

                                            Interest

                                            <br>

                                            <strong>

                                                ₱${parseFloat(
                                                    row.interest_amount || 0
                                                ).toLocaleString(
                                                    undefined,
                                                    {
                                                        minimumFractionDigits:2
                                                    }
                                                )}

                                            </strong>

                                        </div>

                                        <div class="col-md-4">

                                            Principal

                                            <br>

                                            <strong>

                                                ₱${parseFloat(
                                                    row.principal_amount || 0
                                                ).toLocaleString(
                                                    undefined,
                                                    {
                                                        minimumFractionDigits:2
                                                    }
                                                )}

                                            </strong>

                                        </div>

                                        <div class="col-md-4">

                                            Total

                                            <br>

                                            <strong class="text-success">

                                                ₱${parseFloat(
                                                    row.total_amount || 0
                                                ).toLocaleString(
                                                    undefined,
                                                    {
                                                        minimumFractionDigits:2
                                                    }
                                                )}

                                            </strong>

                                        </div>

                                    </div>

                                </div>

                            </div>

                        `;

                    }
                );

                html += `

                    <hr>

                    <div class="text-end">

                        <h5>

                            Total Applied:

                            ₱${totalApplied.toLocaleString(
                                undefined,
                                {
                                    minimumFractionDigits:2,
                                    maximumFractionDigits:2
                                }
                            )}

                        </h5>

                    </div>

                `;

                Swal.fire({

                    title:
                        'Bonus Payment Details',

                    html:
                        html,

                    width:
                        900,

                    confirmButtonText:
                        'Close'

                });

            });

        },

        viewSettlement:(settlementId)=>{

            jsAddon.display.ajaxRequest({

                url:
                    getSettlementDetailsApi,

                type:
                    'GET',

                payload:{

                    settlement_id:
                        settlementId

                },

                dataType:
                    'json'

            }).then((response)=>{

                if(
                    response.isError
                ){

                    Swal.fire(

                        'Error',

                        response.message,

                        'error'

                    );

                    return;

                }

                let html = '';

                let totalAmount = 0;

                $.each(
                    response.data,
                    function(_,row){

                        totalAmount +=
                            parseFloat(
                                row.amount || 0
                            );

                        html += `

                            <div class="card mb-2">

                                <div class="card-body">

                                    <div class="d-flex justify-content-between">

                                        <strong>

                                            ${row.deduction_type}

                                        </strong>

                                        <span>

                                            ${row.settlement_month}

                                        </span>

                                    </div>

                                    <hr>

                                    <div class="row">

                                        <div class="col-md-6">

                                            Amount

                                            <br>

                                            <strong>

                                                ₱${parseFloat(
                                                    row.amount || 0
                                                ).toLocaleString(
                                                    undefined,
                                                    {
                                                        minimumFractionDigits:2
                                                    }
                                                )}

                                            </strong>

                                        </div>

                                        <div class="col-md-6">

                                            Status

                                            <br>

                                            <span class="badge bg-info">

                                                ${row.status}

                                            </span>

                                        </div>

                                    </div>

                                </div>

                            </div>

                        `;

                    }
                );

                html += `

                    <hr>

                    <div class="text-end">

                        <h5>

                            Total Settlement :

                            ₱${totalAmount.toLocaleString(
                                undefined,
                                {
                                    minimumFractionDigits:2
                                }
                            )}

                        </h5>

                    </div>

                `;

                Swal.fire({

                    title:
                        'Settlement Details',

                    html:
                        html,

                    width:
                        800,

                    confirmButtonText:
                        'Close'

                });

            });

        },

        transactionBadge:function(type){

            switch(

                String(type).toUpperCase()

            ){

                case "TRANSFER_IN":

                    return `

                        <span class="badge bg-success">

                            FROM MANAGER

                        </span>

                    `;

                case "PAYMENT_COLLECTION":

                    return `

                        <span class="badge bg-primary">

                            Collection

                        </span>

                    `;

                case "LOAN_RELEASE":

                    return `

                        <span class="badge bg-danger">

                            Loan Release

                        </span>

                    `;

                case "EXPENSE":

                    return `

                        <span class="badge bg-warning text-dark">

                            Expense

                        </span>

                    `;

                case "RETURN TO VAULT":

                    return `

                        <span class="badge bg-info text-dark">

                            Return To Vault

                        </span>

                    `;

                case "ADJUSTMENT":

                    return `

                        <span class="badge bg-secondary">

                            Adjustment

                        </span>

                    `;
                case "CASH IN":

                    return `

                        <span class="badge bg-success">

                            CASH IN

                        </span>

                    `;
                case "CASH OUT":

                    return `

                        <span class="badge bg-danger">

                            CASH OUT

                        </span>

                    `;

                default:

                    return `

                        <span class="badge bg-dark">

                            ${type}

                        </span>

                    `;

            }

        },

          transactionTypeBadge:function(type){

            switch(String(type).toUpperCase()){

                case "CASH IN":

                    return `

                        <span class="badge bg-success">

                            CASH IN

                        </span>

                    `;

                case "CASH OUT":

                    return `

                        <span class="badge bg-danger">

                            CASH OUT

                        </span>

                    `;

                default:

                    return `

                        <span class="badge bg-secondary">

                            -

                        </span>

                    `;

            }

        },

        viewTransaction:function(id){

            jsAddon.display.ajaxRequest({

                url:

                    cashierVaultTransactionApi,

                type:"GET",

                payload:{

                    cashier_transaction_id:id

                },

                dataType:"json"

            }).then(function(response){

                if(response.isError){

                    Swal.fire(

                        "Error",

                        response.message,

                        "error"

                    );

                    return;

                }

                let row = response.data;

                let detailsHtml = "";

                if(row.details && row.details.length){

                    detailsHtml = `
                        <strong class="mt-3">

                                Transaction Details

                            </strong>

                        <table class="table table-bordered table-sm">

                            <thead class="table-light">

                                <tr>

                                    <th width="130">

                                        Type

                                    </th>

                                    <th width="130">

                                        Reference

                                    </th>

                                    <th>

                                        Description

                                    </th>

                                    <th class="text-end" width="140">

                                        Amount

                                    </th>

                                </tr>

                            </thead>

                            <tbody>

                    `;

                    $.each(

                        row.details,

                        function(_,item){

                            detailsHtml += `

                                <tr>

                                    <td>

                                        ${borrowerView.funx.transactionTypeBadge(

                                            item.transaction_type

                                        )}

                                    </td>

                                    <td>

                                        ${item.reference_type ?? "-"}

                                    </td>

                                    <td>

                                        ${item.reference_id ?? "-"}

                                    </td>

                                    <td>

                                        ${item.description ?? "-"}

                                    </td>

                                    <td class="text-end">

                                        ${borrowerView.funx.money(

                                            item.amount

                                        )}

                                    </td>

                                </tr>

                                `;

                        }

                    );

                    detailsHtml += `

                            </tbody>

                        </table>

                    `;

                }

                let denominationHtml = "";

                if(

                    row.denominations

                    &&

                    row.denominations.length

                ){

                    denominationHtml += `

                        <table class="table table-bordered table-sm">

                            <thead>

                                <tr>

                                    <th>

                                        Denomination

                                    </th>

                                    <th class="text-end">

                                        Qty

                                    </th>

                                    <th class="text-end">

                                        Amount

                                    </th>

                                </tr>

                            </thead>

                            <tbody>

                    `;

                    $.each(

                        row.denominations,

                        function(_,item){

                            denominationHtml += `

                                <tr>

                                    <td>

                                        ₱${parseFloat(item.denomination).toLocaleString()}

                                    </td>

                                    <td class="text-end">

                                        ${item.quantity}

                                    </td>

                                    <td class="text-end">

                                        ${borrowerView.funx.money(item.amount)}

                                    </td>

                                </tr>

                            `;

                        }

                    );

                    denominationHtml += `

                            </tbody>

                        </table>

                    `;

                }


                Swal.fire({

                    title:

                        "<b>Cashier Transaction</b>",

                    width:900,

                    confirmButtonText:"Close",

                    html:`

                        <div class="container-fluid text-start">

                            <div class="row">

                                <div class="col-md-6">

                                    <table class="table table-sm">

                                        <tr>

                                            <th width="170">

                                                Reference #

                                            </th>

                                            <td>

                                                ${row.reference_no}

                                            </td>

                                        </tr>

                                        <tr>

                                            <th>

                                                Transaction

                                            </th>

                                            <td>

                                                ${borrowerView.funx.transactionBadge(row.transaction_type)}

                                            </td>

                                        </tr>

                                        <tr>

                                            <th>

                                                Business Date

                                            </th>

                                            <td>

                                                ${row.business_date ?? "-"}

                                            </td>

                                        </tr>

                                        <tr>

                                            <th>

                                                Created By

                                            </th>

                                            <td>

                                                ${row.created_by_name}

                                            </td>

                                        </tr>

                                        <tr>

                                            <th>

                                                Date

                                            </th>

                                            <td>

                                                ${row.created_at}

                                            </td>

                                        </tr>

                                    </table>

                                </div>

                                <div class="col-md-6">

                                    <table class="table table-sm">

                                        <tr>

                                            <th width="170">

                                                Borrower

                                            </th>

                                            <td class="text-end">
                                                ${row.borrower}
                                            </td>

                                        </tr>
                                        <tr>

                                            <th width="170">

                                                Amount

                                            </th>

                                            <td class="text-end">

                                                ${borrowerView.funx.money(row.amount)}

                                            </td>

                                        </tr>

                                     

                                    </table>

                                </div>

                            </div>

                            <hr>

                            <strong>

                                Remarks

                            </strong>

                            <div class="border rounded p-2 mb-3">

                                ${row.remarks ?? "-"}

                            </div>

                            ${detailsHtml} 
                            ${denominationHtml} 

                        </div>

                    `

                });

            });

        },

        loadCashierTransactions: () => {

            if ($.fn.DataTable.isDataTable("#cashierTransactionTable")) {
                $("#cashierTransactionTable").DataTable().destroy();
            }

            jsAddon.display.ajaxRequest({

                url: borrowerCashierTransactionApi,

                type: "GET",

                payload: {

                    borrower_id: borrowerId,

                    business_date:
                    $("#cashier_date_filter").val() === "ALL"
                        ? ""
                        : $("#cashier_business_date").val(),

                    transaction_type: $("#cashier_transaction_type").val(),

                    search: $("#cashier_search").val(),

                    draw: 1,

                    start: 0,

                    length: 10

                },

                dataType: "json"

            }).then((response) => {
                if (response.isError) {

                    Swal.fire(
                        "Error",
                        response.message,
                        "error"
                    );

                    return;
                }

                $("#cashierTransactionTable").DataTable({

                    processing: false,
                    serverSide: false,
                    searching: false,
                    ordering: false,
                    responsive: true,
                    destroy: true,

                    data: response.data,

                    columns: [

                    {
                        data: "business_date",
                        defaultContent: "-"
                    },

                    {
                        data: "reference_no",
                        defaultContent: "-"
                    },

                    {
                        data: "transaction_type",
                        render: function (data) {
                            return borrowerView.funx.transactionBadge(data);
                        }
                    },

                    {
                        data: "remarks",
                        defaultContent: "-"
                    },

                    {
                        data: "amount",
                        className: "text-end",
                        render: function (data) {

                           return Number(data || 0).toLocaleString('en-US', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2
                            });

                        }
                    },

                    {
                        data: "cashier_name",
                        defaultContent: "-"
                    },

                    {
                        data: null,
                        orderable: false,
                        searchable: false,
                        className: "text-center",
                        render: function (row) {

                            return `
                                <button
                                    class="btn btn-sm btn-outline-primary btnView"
                                    data-id="${row.cashier_transaction_id}">
                                    <i class="bi bi-eye"></i>
                                </button>
                            `;

                        }
                    }

                ]

                });

            });

        },


        
        loadBorrowerNotes: () => {

            if ($.fn.DataTable.isDataTable("#borrowerNotesTable")) {
                $("#borrowerNotesTable").DataTable().destroy();
            }

            jsAddon.display.ajaxRequest({

                url: borrowerNotesApi,

                type: "GET",

                payload: {
                    borrower_id: borrowerId,
                    search: $("#borrower_note_search").val()
                },

                dataType: "json"

            }).then((response) => {

                if (response.isError) {

                    Swal.fire(
                        "Error",
                        response.message,
                        "error"
                    );

                    return;
                }

                const notes = response.data || [];

                // =========================================
                // HTML ESCAPE
                // =========================================

                const escapeHtml = function(value) {
                    return $("<div>").text(value ?? "").html();
                };

                // =========================================
                // BORROWER REVIEW NOTES
                // =========================================

                const reviewNotes = response.review_notes || [];

                if (reviewNotes.length > 0) {

                let reviewHtml = "";

                
                reviewNotes.forEach(function(row) {

                    let noteHtml = $("<div>").text(row.note || "").html();

                    // Replace "- ok" and "- done" with green check icons
                    noteHtml = noteHtml.replace(
                        /-\s*(ok|done)\b/gi,
                        '<i class="bi bi-check-circle-fill text-success me-1"></i>'
                    );

                    reviewHtml += `
                        <div class="bg-white rounded p-3 mb-2 border">
                            <div class="text-dark review-note-content">
                                ${noteHtml}
                            </div>
                        </div>
                    `;

                });


                $("#borrowerReviewNotesList").html(reviewHtml);

                $("#borrowerReviewNotes").show();

                $(".profile-card").addClass("has-review-notes");

            } else {

                $("#borrowerReviewNotesList").empty();

                $("#borrowerReviewNotes").hide();

                $(".profile-card").removeClass("has-review-notes");

            }

                // =========================================
                // BORROWER NOTES DATATABLE
                // =========================================

                $("#borrowerNotesTable").DataTable({

                    processing: false,
                    serverSide: false,
                    searching: false,
                    ordering: false,
                    responsive: true,
                    destroy: true,

                    data: notes,

                    columns: [

                        {
                            data: "note_id",
                            render: function(data, type, row, meta) {
                                return meta.row + 1;
                            }
                        },

                        {
                            data: "note",
                            render: function(data) {
                                return `
                                    <div style="white-space:pre-wrap;">
                                        ${escapeHtml(data)}
                                    </div>
                                `;
                            }
                        },

                        {
                            data: "created_at",
                            defaultContent: "-"
                        },

                        {
                            data: "created_by_name",
                            defaultContent: "Unknown User"
                        },

                        {
                            data: null,
                            orderable: false,
                            searchable: false,
                            className: "text-center",

                            render: function(data, type, row) {

                                return `
                                    <button
                                        class="btn btn-sm btn-outline-danger btnDeleteBorrowerNote"
                                        data-id="${row.note_id}"
                                        title="Delete Note">

                                        <i class="bi bi-trash"></i>

                                    </button>
                                `;
                            }
                        }

                    ]

                });

            }).catch((error) => {

                console.error("BORROWER NOTES ERROR:", error);

                Swal.fire(
                    "Error",
                    "Unable to load borrower notes.",
                    "error"
                );

            });

        },


        addBorrowerNote: () => {

            borrowerView.funx.showAddBorrowerNote("normal");

        },

        deleteBorrowerNote: (noteId) => {

            Swal.fire({

                title: "Delete Note?",

                text: "Are you sure you want to delete this borrower note?",

                icon: "warning",

                showCancelButton: true,

                confirmButtonText: "Yes, Delete",

                confirmButtonColor: "#dc3545"

            }).then((result) => {

                if (!result.isConfirmed) {
                    return;
                }

                jsAddon.display.ajaxRequest({

                    url: deleteBorrowerNoteApi,

                    type: "POST",

                    payload: {

                        note_id: noteId,

                        borrower_id: borrowerId

                    },

                    dataType: "json"

                }).then((response) => {

                    if (response.isError) {

                        Swal.fire(
                            "Error",
                            response.message,
                            "error"
                        );

                        return;
                    }

                    Swal.fire(
                        "Deleted!",
                        response.message,
                        "success"
                    );

                    borrowerView.funx.loadBorrowerNotes();

                });

            });

        },



        showAddLoanComaker: (loanId, onSaved = null) => {

            Swal.fire({

                title: '<i class="bi bi-person-plus me-2"></i> Add Co-Maker',

                html: `
                    <div class="text-start">

                        <div class="mb-3">
                            <label class="form-label fw-semibold">
                                Full Name
                            </label>

                            <input
                                type="text"
                                id="comakerName"
                                class="form-control"
                                placeholder="Enter full name">
                        </div>

                        <div class="mb-3">
                            <label class="form-label fw-semibold">
                                Complete Address
                            </label>

                            <textarea
                                id="comakerAddress"
                                class="form-control"
                                rows="3"
                                placeholder="Enter complete address"></textarea>
                        </div>

                    </div>
                `,

                width: "500px",

                showCancelButton: true,

                confirmButtonText:
                    '<i class="bi bi-save me-1"></i> Save Co-Maker',

                cancelButtonText: "Cancel",

                confirmButtonColor: "#198754",

                focusConfirm: false,

                preConfirm: () => {
                    alert("im here");return false;
                    const name = $("#comakerName").val().trim();
                    const address = $("#comakerAddress").val().trim();

                    if (!name) {
                        Swal.showValidationMessage(
                            "Please enter the co-maker's full name."
                        );
                        return false;
                    }

                    if (!address) {
                        Swal.showValidationMessage(
                            "Please enter the co-maker's address."
                        );
                        return false;
                    }

                    return {
                        loan_id: loanId,
                        name: name,
                        address: address
                    };

                }

            }).then((result) => {
                alert("im here");return false;
                if (!result.isConfirmed) return;

                borrowerView.funx.addComaker(result.value);

            });

        },


        showLoanComakers: (loanId) => {

            let comakers = [];

            const escapeHtml = (value) => {
                return $("<div>").text(value ?? "").html();
            };

            const renderComakers = () => {

                if (!comakers.length) {
                    return `
                        <div class="text-center py-4">
                            <i class="bi bi-people text-muted"
                            style="font-size:40px;"></i>

                            <h6 class="mt-2 text-muted">
                                No Co-Makers Found
                            </h6>

                            <small class="text-muted">
                                This loan has no registered co-makers.
                            </small>
                        </div>
                    `;
                }

                let html = `
                    <div class="table-responsive">

                        <table class="table table-bordered table-hover align-middle">

                            <thead class="table-light">
                                <tr>
                                    <th style="width:50px;">#</th>
                                    <th>Co-Maker Details</th>
                                    <th style="width:150px;" class="text-center">
                                        Actions
                                    </th>
                                </tr>
                            </thead>

                            <tbody>
                `;

                comakers.forEach((row, index) => {

                    const name =
                        row.comaker_name ||
                        row.fullname ||
                        row.full_name ||
                        row.name ||
                        "Unknown Co-Maker";

                    const contact =
                        row.contact_number ||
                        row.mobile_number ||
                        row.contact ||
                        "";

                    const address =
                        row.address ||
                        row.comaker_address ||
                        "";

             
                    const isActive = Number(row.isActive) === 1;
                    const status = row.status || (isActive ? "default" : "disabled");

                    html += `
                        <tr class="${!isActive ? 'table-light' : ''}">

                            <td>${index + 1}</td>

                            
                            <td class="text-start">

                                <div class="d-flex flex-column gap-2">

                                    <!-- NAME -->
                                    <div class="fw-bold text-dark" style="font-size: 14px;">
                                        <i class="bi bi-person-circle text-primary me-1"></i>
                                        ${escapeHtml(name)}
                                    </div>

                                    <!-- CONTACT -->
                                    ${contact ? `
                                        <div class="small text-muted">
                                            <i class="bi bi-telephone-fill me-2 text-secondary"></i>
                                            ${escapeHtml(contact)}
                                        </div>
                                    ` : ""}

                                    <!-- ADDRESS -->
                                    ${address ? `
                                        <div class="small text-muted">
                                            <i class="bi bi-geo-alt-fill me-2 text-secondary"></i>
                                            ${escapeHtml(address)}
                                        </div>
                                    ` : ""}

                                    <!-- STATUS -->
                                    <div>
                                        <span class="badge rounded-pill px-3 py-2 ${
                                            status === "disabled"
                                                ? "bg-secondary-subtle text-secondary"
                                                : status === "additional"
                                                    ? "bg-info-subtle text-info-emphasis"
                                                    : "bg-success-subtle text-success-emphasis"
                                        }">

                                            <i class="bi ${
                                                status === "disabled"
                                                    ? "bi-slash-circle"
                                                    : status === "additional"
                                                        ? "bi-person-plus"
                                                        : "bi-check-circle-fill"
                                            } me-1"></i>

                                            ${escapeHtml(status.toUpperCase())}

                                        </span>
                                    </div>

                                    ${!Number(row.isActive) ? `
                                        <div class="small text-danger">
                                            <i class="bi bi-info-circle me-1"></i>
                                            ${escapeHtml(row.disabled_reason || "No reason provided")}
                                        </div>
                                    ` : ""}

                                </div>

                            </td>


                            <td class="text-center">

                                ${isActive ? `

                                    <div class="d-flex justify-content-center gap-1">

                                        <button
                                            type="button"
                                            class="btn btn-sm btn-outline-danger btnDeleteLoanComaker"
                                            data-index="${index}"
                                            title="Disable Co-Maker">

                                            <i class="bi bi-trash"></i>

                                        </button>

                                        <button
                                            type="button"
                                            class="btn btn-sm btn-outline-primary btnPrintComakerAddendum"
                                            data-index="${index}"
                                            title="Print Addendum">

                                            <i class="bi bi-printer"></i>

                                        </button>

                                    </div>

                                ` : `

                                    <span class="badge bg-secondary">
                                        <i class="bi bi-slash-circle me-1"></i>
                                        ${escapeHtml(status.toUpperCase())}
                                    </span>

                                `}

                            </td>

                        </tr>
                    `;

                });

                html += `
                            </tbody>

                        </table>

                    </div>
                `;

                return html;
            };


            // =====================================
            // LOAD CO-MAKERS
            // =====================================

            Swal.fire({

                title: `
                    <i class="bi bi-people me-2"></i>
                    Loan Co-Makers
                `,

                html: `
                    <div class="text-end mb-3">
                        <button
                            type="button"
                            class="btn btn-success btn-sm"
                            id="btnAddLoanComaker">

                            <i class="bi bi-person-plus me-1"></i>
                            Add Co-Maker

                        </button>
                    </div>

                    <div id="loanComakersContainer">
                        <div class="text-center py-4">
                            <div class="spinner-border text-primary"></div>
                            <div class="mt-2 text-muted">
                                Loading co-makers...
                            </div>
                        </div>
                    </div>
                `,

                width: "850px",

                showConfirmButton: false,

                showCloseButton: true,

                didOpen: () => {

                    const loadComakers = () => {

                        jsAddon.display.ajaxRequest({

                            url: loanComakersApi,

                            type: "GET",

                            payload: {
                                loan_id: loanId
                            },

                            dataType: "json"

                        }).then((response) => {

                            if (response.isError) {

                                $("#loanComakersContainer").html(`
                                    <div class="alert alert-danger">
                                        ${escapeHtml(response.message)}
                                    </div>
                                `);

                                return;
                            }

                            comakers = response.data || [];

                            $("#loanComakersContainer").html(
                                renderComakers()
                            );

                        }).catch((error) => {

                            console.error("Load Co-Makers Error:", error);

                            $("#loanComakersContainer").html(`
                                <div class="alert alert-danger">
                                    Unable to load co-makers.
                                </div>
                            `);

                        });

                    };


                    $("#btnAddLoanComaker")
                        .off("click")
                        .on("click", function () {

                            Swal.fire({

                                title: `
                                    <i class="bi bi-person-plus me-2"></i>
                                    Add Co-Maker
                                `,

                                html: `
                                    <div class="text-start">

                                        <div class="mb-3">
                                            <label class="form-label fw-semibold">
                                                Full Name
                                            </label>

                                            <input
                                                type="text"
                                                id="comakerName"
                                                class="form-control"
                                                placeholder="Enter full name">
                                        </div>

                                        <div class="mb-3">
                                            <label class="form-label fw-semibold">
                                                Contact Number
                                            </label>

                                            <input
                                                type="text"
                                                id="comakerContact"
                                                class="form-control"
                                                placeholder="Enter contact number">
                                        </div>

                                        <div class="mb-3">
                                            <label class="form-label fw-semibold">
                                                Complete Address
                                            </label>

                                            <textarea
                                                id="comakerAddress"
                                                class="form-control"
                                                rows="3"
                                                placeholder="Enter complete address"></textarea>
                                        </div>

                                    </div>
                                `,

                                width: "500px",

                                showCancelButton: true,

                                confirmButtonText: `
                                    <i class="bi bi-save me-1"></i>
                                    Save Co-Maker
                                `,

                                cancelButtonText: "Cancel",

                                confirmButtonColor: "#198754",

                                preConfirm: () => {

                                    const name = $("#comakerName").val().trim();
                                    const contact = $("#comakerContact").val().trim();
                                    const address = $("#comakerAddress").val().trim();

                                    if (!name) {
                                        Swal.showValidationMessage(
                                            "Please enter the co-maker's name."
                                        );
                                        return false;
                                    }

                                    if (!address) {
                                        Swal.showValidationMessage(
                                            "Please enter the co-maker's address."
                                        );
                                        return false;
                                    }

                                    return {
                                        loan_id: loanId,
                                        comaker_name: name,
                                        contact_number: contact,
                                        address: address
                                    };

                                }

                            }).then((result) => {
                     
                                if (!result.isConfirmed) return;

                                 borrowerView.funx.addComaker(result.value);

                            });

                        });


                    // DELETE CO-MAKER
                    
                    // DISABLE CO-MAKER
                    $(document)
                        .off("click.loanComaker", ".btnDeleteLoanComaker")
                        .on("click.loanComaker", ".btnDeleteLoanComaker", function () {

                            const index = Number($(this).data("index"));
                            const row = comakers[index];

                            if (!row) return;

                            Swal.fire({

                                title: "Disable Co-Maker?",

                                html: `
                                    <div class="text-start">

                                        <div class="alert alert-warning py-2">
                                            <i class="bi bi-exclamation-triangle me-1"></i>
                                            This co-maker will be disabled but the record will be retained.
                                        </div>

                                        <label class="form-label fw-semibold">
                                            Reason for Disabling
                                        </label>

                                        <textarea
                                            id="comakerDisableReason"
                                            class="form-control"
                                            rows="3"
                                            placeholder="Enter reason why this co-maker is being disabled..."></textarea>

                                    </div>
                                `,

                                icon: "warning",

                                showCancelButton: true,

                                confirmButtonColor: "#dc3545",

                                confirmButtonText: "Yes, Disable",

                                cancelButtonText: "Cancel",

                                preConfirm: () => {

                                    const reason = $("#comakerDisableReason").val().trim();

                                    if (!reason) {

                                        Swal.showValidationMessage(
                                            "Please provide a reason for disabling this co-maker."
                                        );

                                        return false;
                                    }

                                    return {
                                        disabled_reason: reason
                                    };

                                }

                            }).then((result) => {

                                if (!result.isConfirmed) return;

                                jsAddon.display.ajaxRequest({

                                    url: deleteLoanComakerApi,

                                    type: "POST",

                                    payload: {
                                        comaker_id: row.comaker_id,
                                        disabled_reason: result.value.disabled_reason
                                    },

                                    dataType: "json"

                                }).then((response) => {

                                    if (response.isError) {

                                        Swal.fire(
                                            "Error",
                                            response.message,
                                            "error"
                                        );

                                        return;
                                    }

                                    Swal.fire({

                                        icon: "success",

                                        title: "Co-Maker Disabled!",

                                        text: response.message,

                                        timer: 1200,

                                        showConfirmButton: false

                                    }).then(() => {

                                        loadComakers();

                                    });

                                }).catch((error) => {

                                    console.error("Disable Co-Maker Error:", error);

                                    Swal.fire(
                                        "Error",
                                        "Unable to disable co-maker.",
                                        "error"
                                    );

                                });

                            });

                        });



                    // PRINT ADDENDUM
                    $(document)
                        .off("click.loanComaker", ".btnPrintComakerAddendum")
                        .on("click.loanComaker", ".btnPrintComakerAddendum", function () {

                            const index = Number($(this).data("index"));
                            const row = comakers[index];

                            if (!row) return;

                            borrowerView.funx.printComakerAddendum(
                                loanId,
                                row.comaker_id
                            );

                        });


                    loadComakers();

                },

                willClose: () => {

                    $(document).off(".loanComaker");

                }

            });

        },
        addComaker:(value)  => {
            jsAddon.display.ajaxRequest({

            url: addLoanComakerApi,

            type: "POST",

            payload: value,

            dataType: "json"

        }).then((response) => {

            if (response.isError) {

                Swal.fire(
                    "Error",
                    response.message,
                    "error"
                );

                return;
            }

            Swal.fire({

                icon: "success",
                title: "Co-Maker Added!",
                text: response.message,
                timer: 1200,
                showConfirmButton: false

            }).then(() => {

                loadComakers();

            });

        }).catch((error) => {

            console.error("Add Co-Maker Error:", error);

            Swal.fire(
                "Error",
                "Unable to save co-maker.",
                "error"
            );

        });
        },

        printComakerAddendum: (loanId, comakerId) => {

            const xurl = url +
                "loan/printComakerAddendum/" +
                encodeURIComponent(loanId) + "/" +
                encodeURIComponent(comakerId);

            window.open(xurl, "_blank");
        },

        /*
        |--------------------------------------------------------------------------
        | TRANSACTION BADGE
        |--------------------------------------------------------------------------
        */

        transactionBadge:function(type){

            switch(

                String(type).toUpperCase()

            ){

                case "TRANSFER_IN":

                    return `

                        <span class="badge bg-success">

                            FROM MANAGER

                        </span>

                    `;

                case "PAYMENT_COLLECTION":

                    return `

                        <span class="badge bg-primary">

                            Collection

                        </span>

                    `;

                case "LOAN_RELEASE":

                    return `

                        <span class="badge bg-danger">

                            Loan Release

                        </span>

                    `;

                case "EXPENSE":

                    return `

                        <span class="badge bg-warning text-dark">

                            Expense

                        </span>

                    `;

                case "RETURN TO VAULT":

                    return `

                        <span class="badge bg-info text-dark">

                            Return To Vault

                        </span>

                    `;

                case "ADJUSTMENT":

                    return `

                        <span class="badge bg-secondary">

                            Adjustment

                        </span>

                    `;
                case "CASH IN":

                    return `

                        <span class="badge bg-success">

                            CASH IN

                        </span>

                    `;
                case "CASH OUT":

                    return `

                        <span class="badge bg-danger">

                            CASH OUT

                        </span>

                    `;

                default:

                    return `

                        <span class="badge bg-dark">

                            ${type}

                        </span>

                    `;

            }

        },

        /*
        |--------------------------------------------------------------------------
        | MONEY FORMAT
        |--------------------------------------------------------------------------
        */

        money:function(value){

            return "₱"+

                parseFloat(

                    value || 0

                )

                .toLocaleString(

                    undefined,

                    {

                        minimumFractionDigits:2,

                        maximumFractionDigits:2

                    }

                );

        },
    },
    

};

$(document).ready(function(){

    borrowerView.init();

    let today = new Date();

    $(document)
    .off("click", "#btnAddReviewNote")
    .on("click", "#btnAddReviewNote", function () {
        borrowerView.funx.showAddBorrowerNote("borrower_review");

    });

    // ADD NOTE - TOP BUTTON
    $("#btnAddBorrowerNote")
        .off("click")
        .on("click", function() {

            borrowerView.funx.addBorrowerNote();

        });


    // ADD NOTE - TAB BUTTON
    $("#btnAddBorrowerNoteTab")
        .off("click")
        .on("click", function() {

            borrowerView.funx.addBorrowerNote();

        });


    // REFRESH NOTES
    $("#btnRefreshBorrowerNotes")
        .off("click")
        .on("click", function() {

            borrowerView.funx.loadBorrowerNotes();

        });


    // SEARCH NOTES
    $("#btnSearchBorrowerNotes")
        .off("click")
        .on("click", function() {

            borrowerView.funx.loadBorrowerNotes();

        });


    // DELETE NOTE
    $(document)
        .off("click", ".btnDeleteBorrowerNote")
        .on("click", ".btnDeleteBorrowerNote", function() {

            let noteId = $(this).data("id");

            borrowerView.funx.deleteBorrowerNote(noteId);

        });


    
    $(document)

    .off("change", "#cashier_date_filter")

    .on("change", "#cashier_date_filter", function () {

        if ($(this).val() === "DATE") {

            $("#cashier_business_date")
                .prop("disabled", false);

        } else {

            $("#cashier_business_date")
                .val("")
                .prop("disabled", true);

        }

    });


    $(document)

        // Search button
        .off("click", "#btnSearchCashierTransactions")
        .on("click", "#btnSearchCashierTransactions", function () {

            borrowerView.funx.loadCashierTransactions();

        })

        // Press Enter in search box
        .off("keypress", "#cashier_search")
        .on("keypress", "#cashier_search", function (e) {

            if (e.which === 13) {

                borrowerView.funx.loadCashierTransactions();

            }

        })

        // Transaction type changed
        .off("change", "#cashier_transaction_type")
        .on("change", "#cashier_transaction_type", function () {

            borrowerView.funx.loadCashierTransactions();

        })

        // Business date changed
        .off("change", "#cashier_business_date")
        .on("change", "#cashier_business_date", function () {

            borrowerView.funx.loadCashierTransactions();

        })

        // All Transactions / Filter by Date
        .off("change", "#cashier_date_filter")
        .on("change", "#cashier_date_filter", function () {

            if ($(this).val() === "DATE") {

                $("#cashier_business_date")
                    .prop("disabled", false);

            } else {

                $("#cashier_business_date")
                    .val("")
                    .prop("disabled", true);

            }

            borrowerView.funx.loadCashierTransactions();

        });


    $("#schedule_until").val(
        today.getFullYear() +
        "-" +
        String(today.getMonth() + 1).padStart(2, '0')
    );


     $(document)

        .off(

            "click",

            ".btnView"

        )

        .on(

            "click",

            ".btnView",

            function(){
                borrowerView.funx.viewTransaction(

                    $(this).data("id")

                );

            }

        );

    $("#btnCreateSettlementLoan").click(function(){

        let loanProductId =
            $("#selected_loan_product_id")
            .val();

        if(!loanProductId){

            Swal.fire({
                icon:'warning',
                title:'Select Loan Product'
            });

            return;
        }
       
        let settlementIds =
        borrowerView.settlements
        .filter(
            x =>
                x.status === 'UNPAID'
        )
        .map(
            x =>
                x.settlement_id
        );

        let payload = {

            borrower_id:borrowerId,

            settlement_ids:
                settlementIds,

            loan_product_id:
                loanProductId,

            loan_amount:
                $("#settlement_total_amount").val(),

            loan_purpose:
                "DEFICIT SETTLEMENT",

            loan_terms:
                $("#settlement_term").val(),

            approved_interest_rate:
                $("#settlement_interest").val(),

            approved_processing_fee:
                0,

            primary_card_name:
                "DEFICIT SETTLEMENT",

            primary_card_number:
                "",

            secondary_card_name:
                "",

            secondary_card_number:
                "",

            interest_amount:
                $("#settlement_interest_amount").val(),

            processingfee_amount:
                $("#settlement_penalty_amount").val(),

            net_proceeds:
                $("#settlement_amount").val(),

            comakers: [],
            details:borrowerView.settlemenDetailsData,
            

        };

        console.log(payload);

        Swal.fire({

            title:'Create Settlement Loan?',

            text:'This will create a new settlement loan request.',

            icon:'question',

            showCancelButton:true,

            confirmButtonText:'Submit'

        }).then((result)=>{

            if(result.isConfirmed){

                borrowerView.funx.addYearlySettlement(
                    payload
                );

            }

        });

    });

    $(document).on(
        'click',
        '.btn-view-settlement',
        function(){

            let details =
                $(this).data(
                    'details'
                ) || [];

            console.log(
            'Settlement Details:',
            details
        );

            let html = '';

           $.each(details, function (_, detail) {

            let dueAmount = parseFloat(detail.due_amount) || 0;
            let paidAmount = parseFloat(detail.paid_amount) || 0;
            let lackingAmount = Math.max(0, dueAmount - paidAmount);

            let status = '';

            if (lackingAmount <= 0) {

                status = '<span class="badge bg-success">PAID</span>';

            } else if (paidAmount > 0) {

                status = '<span class="badge bg-warning text-dark">PARTIAL</span>';

            } else {

                status = '<span class="badge bg-danger">UNPAID</span>';

            }

            html += `
                <div class="card mb-3">
                    <div class="card-body">

                        <div class="d-flex justify-content-between">
                            <strong>${detail.product_name}</strong>
                            ${status}
                        </div>

                        <hr>

                        <div class="d-flex justify-content-between">
                            <span>Due</span>
                            <strong>
                                ₱${dueAmount.toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2
                                })}
                            </strong>
                        </div>

                        <div class="d-flex justify-content-between">
                            <span>Paid</span>
                            <strong class="text-success">
                                ₱${paidAmount.toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2
                                })}
                            </strong>
                        </div>

                        <div class="d-flex justify-content-between">
                            <span>Lacking</span>
                            <strong class="text-danger">
                                ₱${lackingAmount.toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2
                                })}
                            </strong>
                        </div>

                    </div>
                </div>
            `;
        });

            Swal.fire({

                title:
                    'Settlement Details',

                html:
                    html,

                width:
                    700,

                confirmButtonText:
                    'Close'

            });

        }
    );
    
    // $(document).on(
    //     'click',
    //     '.btn-settle-yearly',
    //     function(){

    //         let amount =
    //             parseFloat(
    //                 $(this).data('amount')
    //             );

    //         let month =
    //             $(this).data('month');

    //         borrowerView.funx.openSettlementLoan(
    //             amount,
    //             month
    //         );

    //     }
    // );

   $(document).on(
        "click",
        ".btn-settle-loan",
        function(){
            borrowerView.funx.openSettlementLoan(

                $(this).data("loan-id"),

                parseFloat(
                    $(this).data("total_deficit")
                ),

                $(this).data("details"),

                $(this).data("info")

            );

        }
    );

    $(document)
        .off(
            "click",
            "#btnViewSettlementDetails"
        )
        .on(
            "click",
            "#btnViewSettlementDetails",
            function(){

                let html = `
                    <div class="table-responsive">

                        <table class="table table-bordered table-sm">

                            <thead>

                                <tr>

                                    <th>Month</th>

                                    <th class="text-end">Due</th>

                                    <th class="text-end">Paid</th>

                                    <th class="text-end">Unpaid</th>

                                </tr>

                            </thead>

                            <tbody>
                `;

               $.each(
                borrowerView.settlemenDetailsData,
                function(_, d){

                    html += `

                        <tr>

                            <td>

                                ${d.settlement_month}

                            </td>

                            <td class="text-end">

                                ₱${parseFloat(
                                    d.due_amount || 0
                                ).toLocaleString(
                                    undefined,
                                    {
                                        minimumFractionDigits:2,
                                        maximumFractionDigits:2
                                    }
                                )}

                            </td>

                            <td class="text-end">

                                ₱${parseFloat(
                                    d.paid_amount || 0
                                ).toLocaleString(
                                    undefined,
                                    {
                                        minimumFractionDigits:2,
                                        maximumFractionDigits:2
                                    }
                                )}

                            </td>

                            <td class="text-end text-danger">

                                ₱${parseFloat(
                                    d.unpaid_amount || 0
                                ).toLocaleString(
                                    undefined,
                                    {
                                        minimumFractionDigits:2,
                                        maximumFractionDigits:2
                                    }
                                )}

                            </td>

                        </tr>

                    `;

                }
            );

                html += `

                            </tbody>

                        </table>

                    </div>

                `;

                Swal.fire({

                    title:
                        "Settlement Details",

                    html:
                        html,

                    width:
                        900,

                    confirmButtonText:
                        "Close"

                });

            }
        );

    $(document).on(
        'click',
        '.btn-settle',
        function(){

            let month =
                $(this).data('month');

            let amount =
                parseFloat(
                    $(this).data('amount')
                );

            let details =
                $(this).data('details') || [];

            let breakdownHtml = '';

            $.each(
                details,
                function(_,detail){

                    breakdownHtml += `

                        <div class="d-flex justify-content-between">

                            <span>

                                ${detail.product_name}

                            </span>

                            <strong>

                                ₱${parseFloat(
                                    detail.amount
                                ).toLocaleString(
                                    undefined,
                                    {
                                        minimumFractionDigits:2,
                                        maximumFractionDigits:2
                                    }
                                )}

                            </strong>

                        </div>

                    `;

                }
            );

            Swal.fire({

                title:'Settle Deficit?',

                html:`

                    <div class="text-start">

                        <strong>Month:</strong>

                        ${month}

                        <br>

                        <strong>Deficit:</strong>

                        ₱${amount.toLocaleString(
                            undefined,
                            {
                                minimumFractionDigits:2
                            }
                        )}

                        <hr>

                        <strong>
                            Settlement Breakdown
                        </strong>

                        ${breakdownHtml}

                    </div>

                `,

                icon:'warning',

                showCancelButton:true,

                confirmButtonText:
                    'Save Settlement'

            }).then((result)=>{

                if(result.isConfirmed){

                    borrowerView.funx
                    .addSettlement(
                        month,
                        amount,
                        details
                    );

                }

            });

        }
    );

    $(document).on(
        'click',
        '.btn-pay',
        function(){

            let month =
                $(this).data(
                    'month'
                );

            let salary_id =
                $(this).data(
                    'salaryid'
                );


            let loans =
                $(this).data(
                    'loans'
                ) || [];

            let totalAmount = 0;

            let html = `
                <div class="text-start">
            `;

            $.each(
                loans,
                function(_,loan){

                    totalAmount +=
                        parseFloat(
                            loan.amount || 0
                        );

                    html += `

                        <div class="d-flex justify-content-between">

                            <span>

                                ${loan.product_name}

                            </span>

                            <strong>

                                ₱${parseFloat(
                                    loan.amount || 0
                                ).toLocaleString(
                                    undefined,
                                    {
                                        minimumFractionDigits:2,
                                        maximumFractionDigits:2
                                    }
                                )}

                            </strong>

                        </div>

                    `;

                }
            );

            html += `

                <hr>

                <div class="d-flex justify-content-between">

                    <strong>

                        Total Payment

                    </strong>

                    <strong class="text-success">

                        ₱${totalAmount.toLocaleString(
                            undefined,
                            {
                                minimumFractionDigits:2,
                                maximumFractionDigits:2
                            }
                        )}

                    </strong>

                </div>

            </div>
            `;

            Swal.fire({

                title:
                    'Confirm Payment',

                html:
                    html,

                icon:
                    'question',

                showCancelButton:
                    true,

                confirmButtonText:
                    'Yes, Pay',

                cancelButtonText:
                    'Cancel',

                confirmButtonColor:
                    '#198754'

            }).then(
                (result)=>{

                    if(
                        result.isConfirmed
                    ){

                        borrowerView.funx
                        .addSalaryPayment({

                            borrower_id:
                                borrowerId,

                            salary_id:
                                salary_id,

                            payment_month:
                                month,

                            details:
                                loans

                        });

                    }

                }
            );

        }
    );

    

    $(document).on(
        'click',
        '.settlement-product-card',
        function(){

            $(".settlement-product-card")
                .removeClass(
                    'selected-card'
                );

            $(this)
                .addClass(
                    'selected-card'
                );

            $("#selected_loan_product_id")
                .val(
                    $(this)
                    .data(
                        'loan-product-id'
                    )
                );

            $("#settlement_term")
                .val(
                    $(this)
                    .data(
                        'max-term'
                    )
                );

            computeSettlementAmounts();

        }
    );

    $(document).on(
        'keyup change',
        '#settlement_amount, #settlement_term, #settlement_interest, #settlement_penalty',
        function(){
            computeSettlementAmounts();

        }
    );
    

    $("#btnGenerateSchedule").click(async function () {
        await borrowerView.funx.getPaymentReport();
        borrowerView.funx.generateSchedule();
    });

    $.validator.addMethod(
        "notEqualTo",
        function(value, element, param) {
            return value != $(param).val();
        },
        "Primary and Secondary cards must be different."
    );

    $("#loanForm").validate({

        rules: {

            loan_product_id: {
                required: true
            },

            loan_amount: {
                required: true,
                min: 1,
                max: 2000000
            },

            loan_terms: {
                required: true,
                number: true,
                min: 1
            },

            monthly_interest_deduction: {
                required: true,
                number: true
            },

            approved_interest_rate: {
                required: true,
                number: true
            },

            approved_processing_fee: {
                required: true,
                number: true
            },

            primary_card_number: {
                required: true
            },
            secondary_card_number: {
                required: true
            },
            primary_card_name: {
                required: true
            },
            secondary_card_name: {
                required: true,
                notEqualTo: "#primary_card_name"
            },
            

            loan_purpose: {
                required: true
            }

        },

        messages: {

            loan_product_id: "Please select a loan product.",

            loan_amount: "Loan amount is required.",

            loan_terms: "Loan terms is required.",

            monthly_interest_deduction: "Monthly interest deduction is required.",

            approved_interest_rate: "Interest rate is required.",

            approved_processing_fee: "Processing fee is required.",

            primary_card_number: "Collateral is required.",

            loan_purpose: "Loan purpose is required.",
            secondary_card_name: {
                required: "Please select the secondary card.",
                notEqualTo: "Secondary card must be different from the primary card."
            }

        },

        errorClass: "is-invalid",

        validClass: "is-valid",

        highlight: function(element) {

            $(element)
                .addClass("is-invalid")
                .removeClass("is-valid");

        },

        unhighlight: function(element) {

            $(element)
                .removeClass("is-invalid")
                .addClass("is-valid");

        }

    });

    $("#btnSaveLoan").click(function(e){
        e.preventDefault();

        if (!$("#loanForm").valid()) {
            return;
        }

        if ($(".co-maker-item").length === 0) {
            console.log("No co-makers");
            Swal.fire({
                icon: "warning",
                title: "Co-Maker Required",
                text: "Please add at least one co-maker."
            });

            return;
        }

        let comakers = [];
        let bonusDeductions = [];

        $(".co-maker-item").each(function(){

            comakers.push({

                name:
                    $(this)
                    .find(".cm_name")
                    .val(),

                phone:
                    $(this)
                    .find(".cm_phone")
                    .val(),

                address:
                    $(this)
                    .find(".cm_address")
                    .val()

            });

        });


        $("#bonusDeductionBody tr").each(function(){

            bonusDeductions.push({

                deduction_type:

                    $(this)
                    .find('.deduction_type')
                    .val(),

                amount:

                    parseFloat(

                        $(this)
                        .find('.deduction_amount')
                        .val()

                    ) || 0

            });

        });

        let payload = {
            borrower_id:
                borrowerId,
            loan_product_id:
                $("#loan_product_id").val(),
            loan_amount:
                $("#loan_amount").val(),
            loan_purpose:
                $("#loan_purpose").val(),
            loan_terms:
                $("#loan_terms").val(),
            approved_interest_rate:
                $("#approved_interest_rate").val(),
            approved_processing_fee:
                $("#approved_processing_fee").val(),
            primary_card_name:
                $("#primary_card_name").val(),
            primary_card_number:
                $("#primary_card_number").val(),
            secondary_card_name:
                $("#secondary_card_name").val(),
            secondary_card_number:
                $("#secondary_card_number").val(),
            interest_amount:
                $("#interest_amount").val(),
            processingfee_amount:
                $("#processingfee_amount").val(),
            net_proceeds:
                $("#net_proceeds").val(),
            monthly_interest_deduction:
                $("#monthly_interest_deduction").val(),
            comakers:
                comakers,
            bonus_deductions:
                bonusDeductions,
            
            

        };

        console.log(payload);
        borrowerView.funx.addloan(payload)
    });

    $("#addCoMaker").on("click", function () {
        let html = `
        <div class="co-maker-item border rounded p-3 mt-2 bg-light">

            <div class="d-flex justify-content-between align-items-center mb-3">

                <strong>
                    <i class="bi bi-people"></i>
                    Co-Maker
                </strong>

                <div>

                    <label class="form-check-label me-3">

                        <input
                            type="checkbox"
                            class="form-check-input toggleBorrowerSelect">

                        Use Borrower List

                    </label>

                    <button
                        type="button"
                        class="btn btn-danger btn-sm removeCoMaker">

                        <i class="bi bi-trash"></i>

                    </button>

                </div>

            </div>

            <div class="row">

                <div class="col-md-4 mb-3 borrower-select-wrapper d-none">

                    <label class="form-label">

                        Select Borrower

                    </label>

                    <select
                        class="form-select coMakerSelect">

                        ${borrowerView.funx.buildBorrowerOptions()}

                    </select>

                </div>

                <div class="col-md-4 mb-3">

                    <label class="form-label">

                        Name

                    </label>

                    <input
                        type="text"
                        class="form-control cm_name">

                </div>

                <div class="col-md-4 mb-3">

                    <label class="form-label">

                        Phone

                    </label>

                    <input
                        type="text"
                        class="form-control cm_phone">

                </div>

                <div class="col-md-4 mb-3">

                    <label class="form-label">

                        Address

                    </label>

                    <input
                        type="text"
                        class="form-control cm_address">

                </div>

            </div>

        </div>
        `;

        let $html = $(html);

        $("#coMakerContainer")
            .append($html);

        $html.find(".coMakerSelect").select2({

            width: "100%",

            placeholder: "Select Co-Maker",

            dropdownParent: $html

        });

    });

    $(document).on(
        'change',
        '.toggleBorrowerSelect',
        function(){

            let container =
                $(this)
                .closest('.co-maker-item');

            container
                .find('.borrower-select-wrapper')
                .toggleClass(
                    'd-none',
                    !$(this).is(':checked')
                );

        }
    );

    $(document).on(
        'change',
        '.coMakerSelect',
        function(){

            let selected =
                $(this)
                .find(':selected');

            let container =
                $(this)
                .closest('.co-maker-item');

            container
                .find('.cm_name')
                .val(
                    selected.data('name')
                );

            container
                .find('.cm_phone')
                .val(
                    selected.data('phone')
                );

            container
                .find('.cm_address')
                .val(
                    selected.data('address')
                );

        }
    );

    $(document).on(
        'click',
        '.removeCoMaker',
        function(){

            $(this)
                .closest('.co-maker-item')
                .remove();

        }
    );

    $('#loanModal').on('shown.bs.modal', function () {
        borrowerView.funx.fillLoanProductDropdown();
         $("#primary_card_name").val(borrowerView.borowerDetails.primary_card_name);        
         $("#secondary_card_name").val(borrowerView.borowerDetails.secondary_card_name);        

         $("#primary_card_number").val(borrowerView.borowerDetails.primary_card_number);        
         $("#secondary_card_number").val(borrowerView.borowerDetails.secondary_card_number);        
    });

    $(document).on('shown.bs.tab', '[data-bs-toggle="pill"]', function (e) {
   
        let target = $(this).attr('data-bs-target');

        console.log(target);

        if (target == '#paymentReportTab') {
            borrowerView.funx.generateSchedule();

        }
        if (target == '#cashierTransactionTab') {
            borrowerView.funx.loadCashierTransactions();

        }
        if (target == '#borrowerNotesTab') {
          borrowerView.funx.loadBorrowerNotes();

        }

    });


    


    $(document).off('keyup.loanAmount change.loanAmount', '#loan_amount');

    $(document).on(
        'keyup.loanAmount change.loanAmount change.loanProduct',
        '#loan_amount,#loan_terms,#approved_interest_rate,#approved_processing_fee',
        function () {

            let amount = parseFloat($("#loan_amount").val()) || 0;

            let term = parseFloat($("#loan_terms").val()) || 0;

            let interestRate =
                parseFloat($("#approved_interest_rate").val()) || 0;

            let processingFeePercent =
                parseFloat($("#approved_processing_fee").val()) || 0;

            // Processing Fee Amount
            let processingFeeAmount =
                (amount * processingFeePercent) / 100;

            // Interest Amount
            let interestAmount =
                ((amount * interestRate) / 100) * term;

            // Net Proceeds
            let netProceeds = amount;

            if (processingFeePercent > 0) {

                netProceeds = amount - processingFeeAmount;

            } else {

                netProceeds = amount - interestAmount;

            }

            $("#interest_amount").val(
                interestAmount.toFixed(2)
            );

            $("#processingfee_amount").val(
                processingFeeAmount.toFixed(2)
            );

            $("#net_proceeds").val(
                netProceeds.toFixed(2)
            );
        },
    );

    $(document).on(
        'click',
        '.btn-remove-deduction',
        function(){

            $(this)
                .closest('tr')
                .remove();

        }
    );

    $(document).on(
        'click',
        '.btn-view-bonus',
        function(){

            let collectionId =
                $(this).data(
                    'collection-id'
                );

            borrowerView.funx
                .viewBonusDetails(
                    collectionId
                );

        }
    );

    $(document).on(
    'click',
    '.btn-pay-bonus',
        function(){

            let collectionId =
                $(this).data(
                    'collection-id'
                );

            let deductionAmount =
                parseFloat(
                    $(this).data(
                        'deduction-amount'
                    ) || 0
                );

            let creditedAmount =
                parseFloat(
                    $(this).data(
                        'credited-amount'
                    ) || 0
                );

            let type =
                $(this).data(
                    'type'
                );

            let sukli =
                Math.max(
                    0,
                    creditedAmount -
                    deductionAmount
                );

            Swal.fire({

                title:
                    'Confirm Bonus Payment',

                html:`

                    <strong>

                        ${type}

                    </strong>

                    <br><br>

                    Required Deduction:

                    <strong>

                        ₱${deductionAmount.toLocaleString(
                            undefined,
                            {
                                minimumFractionDigits:2
                            }
                        )}

                    </strong>

                    <br><br>

                    Credited Benefit:

                    <strong>

                        ₱${creditedAmount.toLocaleString(
                            undefined,
                            {
                                minimumFractionDigits:2
                            }
                        )}

                    </strong>

                    <br><br>

                    Sukli:

                    <strong class="text-primary">

                        ₱${sukli.toLocaleString(
                            undefined,
                            {
                                minimumFractionDigits:2
                            }
                        )}

                    </strong>

                `,

                icon:'question',

                showCancelButton:true,

                confirmButtonText:
                    'PAY NOW',

                cancelButtonText:
                    'CANCEL'

            }).then(
                function(result){

                    if(
                        result.isConfirmed
                    ){

                        borrowerView.funx
                            .payBonusCollection(
                                collectionId
                            );

                    }

                }
            );

        }
    );

    $(document).on(
    'click',
    '.btn-settle-bonus',
        function(){

            const now = new Date();

            let loanId =
                $(this).data(
                    'loan-id'
                );


            let deductionId =
                $(this).data(
                    'bonus-deduction-id'
                );

            let amount =
                parseFloat(
                    $(this).data(
                        'amount'
                    )
                );

            let type =
                $(this).data(
                    'type'
                );
            let payment_amount  =
                $(this).data(
                    'payment-amount'
                );

            let month = now.getFullYear() +
                                '-' +
                                String(now.getMonth() + 1).padStart(2, '0');

            $.each(
                borrowerView.settlementDeficit.details,
                function (_, loan) {

                    if (parseInt(loan.info.loan_id) === parseInt(loanId)) {

                        if (loan.info.loan_product_id == 1) {

                            let dueDate = new Date(loan.info.due_date);

                            month =
                                dueDate.getFullYear() +
                                '-' +
                                String(dueDate.getMonth() + 1).padStart(2, '0');

                        }else{
                            // Fallback to current month
                           
                            month =
                                now.getFullYear() +
                                '-' +
                                String(now.getMonth() + 1).padStart(2, '0');
                        }

                        return false; // break $.each

                    }

                }
            );

            Swal.fire({

                title:
                    'Add to Settlement?',

                html:`

                    <strong>

                        ${type}

                    </strong>

                    <br><br>

                    Amount

                    <h3>

                        ₱${amount.toLocaleString(
                            undefined,
                            {
                                minimumFractionDigits:2
                            }
                        )}

                    </h3>

                    This amount will be added to the borrower's settlement.

                `,

                icon:'question',

                showCancelButton:true,

                confirmButtonText:
                    'ADD TO SETTLEMENT'

            }).then(
                function(result){

                    if(
                        result.isConfirmed
                    ){

                      borrowerView.funx
                        .addBonusSettlement({

                            borrower_id:
                                borrowerId,

                            loan_id:
                                loanId,

                            bonus_deduction_id:
                                deductionId,

                            deduction_type:
                                type,

                            amount:
                                amount,
                            payment_amount :payment_amount,
                            settlement_month:month

                        });

                    }

                }

            );

        }
    );


    $(document).on(
        'click',
        '.btn-print-settlement-acknowledgement',
        function () {

            let details =
                $(this).data('details') || [];

            console.log('DETAILS:', details);

            if (!details || !details.length) {

                Swal.fire({
                    icon: 'warning',
                    title: 'No Settlement Details',
                    text: 'Settlement details were not found.'
                });

                return;
            }

            const settlementId =
                details[0].settlement_id;

            const loanId =
                details[0].loan_id;


            borrowerView.funx.generateStatementSettlement(
                settlementId,
                loanId,
                details
            );

        }
    );

    $(document).on(
    'click',
    '.btn-print-acknowledgement',
        function () {

            const payments =
                $(this).attr('data-payments');
            const salary =
                $(this).attr('data-salary');
            const currentMonth =
                $(this).attr('data-currentMonth');

            if (!payments) {

                Swal.fire({
                    icon: 'warning',
                    title: 'No Payments',
                    text: 'No payment records found.'
                });

                return;
            }

            try {

                const parsedPayments =
                    JSON.parse(payments);

                borrowerView.funx
                    .generateMonthlyPaymentAcknowledgement(
                        parsedPayments,
                        salary,
                        currentMonth
                    );

            } catch (error) {

                console.error(
                    'Invalid payment data:',
                    error
                );

                Swal.fire({
                    icon: 'error',
                    title: 'Invalid Payment Data',
                    text: 'Unable to read the payment records.'
                });

            }

        }
    );

    $("#btnAddBonusDeduction").click(function(){

        $("#bonusDeductionBody").append(`

            <tr>

                <td>

                    <select
                        class="form-control deduction_type">

                        <option value="MIDYEAR">
                            Midyear Bonus
                        </option>

                        <option value="YEAR_END">
                            Year End Bonus
                        </option>

                        <option value="PBB">
                            PBB
                        </option>

                        <option value="CLOTHING">
                            Clothing Allowance
                        </option>

                        <option value="CHALK">
                            Chalk Allowance
                        </option>

                        <option value="PEI">
                            PEI
                        </option>
                        <option value="SRI">
                            SRI
                        </option>

                    </select>

                </td>

                <td>

                    <input
                        type="number"
                        class="form-control deduction_amount"
                        value="0">

                </td>

                <td>

                    <button
                        type="button"
                        class="btn btn-danger btn-remove-deduction">

                        Remove

                    </button>

                </td>

            </tr>

        `);

    });

    $(document).on('change', '#loan_product_id', function () {

        const loanProductId = $(this).val();
        $("#bonusDeductionBody").empty();

        if (loanProductId == "1") {

            const deductions = [
                { type: "MIDYEAR",  label: "Midyear Bonus",      amount: 25000 },
                { type: "YEAR_END", label: "Year End Bonus",     amount: 25000 },
                { type: "PBB",      label: "PBB",                amount: 10000 },
                { type: "CLOTHING", label: "Clothing Allowance", amount: 6000 },
                { type: "CHALK",    label: "Chalk Allowance",    amount: 5000 },
                { type: "PEI",      label: "PEI",                amount: 5000 }
            ];

            $.each(deductions, function (_, deduction) {

                $("#bonusDeductionBody").append(`
                    <tr>

                        <td>
                            <select class="form-control deduction_type">

                                <option value="MIDYEAR" ${deduction.type == 'MIDYEAR' ? 'selected' : ''}>
                                    Midyear Bonus
                                </option>

                                <option value="YEAR_END" ${deduction.type == 'YEAR_END' ? 'selected' : ''}>
                                    Year End Bonus
                                </option>

                                <option value="PBB" ${deduction.type == 'PBB' ? 'selected' : ''}>
                                    PBB
                                </option>

                                <option value="CLOTHING" ${deduction.type == 'CLOTHING' ? 'selected' : ''}>
                                    Clothing Allowance
                                </option>

                                <option value="CHALK" ${deduction.type == 'CHALK' ? 'selected' : ''}>
                                    Chalk Allowance
                                </option>

                                <option value="PEI" ${deduction.type == 'PEI' ? 'selected' : ''}>
                                    PEI
                                </option>

                            </select>
                        </td>

                        <td>
                            <input
                                type="number"
                                class="form-control deduction_amount"
                                value="${deduction.amount}">
                        </td>

                        <td>
                            <button
                                type="button"
                                class="btn btn-danger btn-remove-deduction">
                                Remove
                            </button>
                        </td>

                    </tr>
                `);

            });

        }

    });

    $('#loanStatusFilter').on('change', function () {

        const status = $(this).val();

        borrowerView.funx.getLoans(status);

    });


    function computeSettlementAmounts(){

        let amount = parseFloat(
            $("#settlement_amount").val()
        ) || 0;

        let selectedCard =
            $(".settlement-product-card.selected-card");

        if(
            selectedCard.length == 0
        ){
            return;
        }

        let interestRate =
        parseFloat(
            $("#settlement_interest").val()
        ) || 0;

        let penaltyRate =
        parseFloat(
            $("#settlement_penalty").val()
        ) || 0;

        let interestAmount =
            amount *
            (interestRate / 100);

        let penaltyAmount =
            amount *
            (penaltyRate / 100);

        let totalLoanAmount =
            amount +
            penaltyAmount;

        let netRelease =
            amount;

        $("#settlement_interest_amount")
            .val(
                interestAmount.toFixed(2)
            );

        $("#settlement_penalty_amount")
            .val(
                penaltyAmount.toFixed(2)
            );

        $("#settlement_total_amount")
            .val(
                totalLoanAmount.toFixed(2)
            );

        $("#summarySettlement")
            .html(
                "₱" +
                amount.toLocaleString()
            );

        $("#summaryNet")
            .html(
                "₱" +
                netRelease.toLocaleString()
            );

        $("#summaryTotal")
            .html(
                "₱" +
                totalLoanAmount.toLocaleString()
            );

    }

});

