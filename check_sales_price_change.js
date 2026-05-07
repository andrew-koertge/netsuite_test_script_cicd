/**
 *@NApiVersion 2.1
 *@NScriptType UserEventScript
 */
define(['N/log', 'N/runtime', 'N/email', 'N/search'], function(log, runtime, email, search) {

    function findLocationEmail(locationId) {
        if (!locationId) {
            return '';
        }

        var locationFields = search.lookupFields({
            type: search.Type.LOCATION,
            id: locationId,
            columns: ['custrecord_locationemailaddress']
        });

        return locationFields.custrecord_locationemailaddress || '';
    }

    function afterSubmit(scriptContext) {
        try {
            if (scriptContext.type !== scriptContext.UserEventType.EDIT) {
                return;
            }

            var oldRecord = scriptContext.oldRecord;
            var newRecord = scriptContext.newRecord;

            var recordId = newRecord.getValue({ fieldId: 'tranid' });
            var getUnderwriter = newRecord.getText({ fieldId: 'custbody_underwriter' });

            var newSalesPrice = newRecord.getValue({
                fieldId: 'custbody_cp_actual_sales_price'
            });

            var oldSalesPrice = oldRecord ? oldRecord.getValue({
                fieldId: 'custbody_cp_actual_sales_price'
            }) : null;

            var newLoanPrice = newRecord.getValue({
                fieldId: 'custbody_cp_actual_loan_amount'
            });

            var oldLoanPrice = oldRecord ? oldRecord.getValue({
                fieldId: 'custbody_cp_actual_loan_amount'
            }) : null;

            var salesPriceChanged = newSalesPrice !== oldSalesPrice;
            var loanAmountChanged = newLoanPrice !== oldLoanPrice;

            log.audit({
                title: 'After Submit triggered',
                details: JSON.stringify({
                    recordId: recordId,
                    underwriter: getUnderwriter,
                    newSalesPrice: newSalesPrice,
                    oldSalesPrice: oldSalesPrice,
                    newLoanPrice: newLoanPrice,
                    oldLoanPrice: oldLoanPrice,
                    salesPriceChanged: salesPriceChanged,
                    loanAmountChanged: loanAmountChanged
                })
            });

            if (!salesPriceChanged && !loanAmountChanged) {
                return;
            }

            if (getUnderwriter !== 'General Title Insurance Company') {
                return;
            }

            var locationId = newRecord.getValue({ fieldId: 'location' });
            var locationText = newRecord.getText({ fieldId: 'location' }) || '';
            var recipientEmail = findLocationEmail(locationId);

            log.audit({
                title: 'Location Email Lookup',
                details: JSON.stringify({
                    locationId: locationId,
                    locationText: locationText,
                    recipientEmail: recipientEmail
                })
            });

            if (!recipientEmail) {
                log.error({
                    title: 'No location email found',
                    details: 'No email found on Location record ' + locationId + ' (' + locationText + ')'
                });
                return;
            }

            var changedFields = [];

            if (salesPriceChanged) {
                changedFields.push('Sales Price');
            }

            if (loanAmountChanged) {
                changedFields.push('Loan Amount');
            }

            var changeDescription = changedFields.join(' and ');

            var emailBody = 'The following value';
                emailBody += changedFields.length > 1 ? 's have' : ' has';
                emailBody += ' changed for file #' + recordId + ': ' + changeDescription + '.\n\n';
                emailBody += 'Please verify that the fee calculations do not need to be altered for this transaction.';

            email.send({
                author: runtime.getCurrentUser().id,
                recipients: recipientEmail,
                subject: 'There has been a change in sales price for file #' + recordId,
                body: emailBody
            });

            log.audit({
                title: 'Email sent',
                details: 'Email sent for file #' + recordId + ' to ' + recipientEmail
            });

        } catch (e) {
            log.error({
                title: 'Script failed',
                details: e.name + ': ' + e.message
            });
        }
    }

    return {
        afterSubmit: afterSubmit
    };
});