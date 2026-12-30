// src-tauri/src/commands/transaction_commands.rs

use crate::models::{RecurringInfo, Transaction, TransactionForTable};
use crate::DbState;
use rusqlite::Result as RusqliteResult;
use rusqlite::{params, ToSql};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use tauri::State; // Assuming DbState is in lib.rs or main.rs and accessible

#[derive(Deserialize, Debug)]
pub struct TransactionUpdatePayload {
    // Define the fields you expect to receive for an update
    // This should mirror the structure sent from TypeScript,
    // but only include fields that can actually be updated.
    // All fields should be Option<T> because the frontend might only send changed fields.
    pub date: Option<String>,
    pub amount: Option<f64>,
    pub currency: Option<String>,
    pub description: Option<String>,
    #[serde(rename = "type")]
    pub transaction_type: Option<String>,
    pub category: Option<String>,
    pub is_chomesh: Option<bool>,
    pub recipient: Option<String>,
    pub payment_method: Option<Option<String>>,
    pub original_amount: Option<f64>,
    pub original_currency: Option<String>,
    pub conversion_rate: Option<f64>,
    pub conversion_date: Option<String>,
    pub rate_source: Option<String>,
    // user_id is typically not updated by the user directly
    // updated_at should be handled by the database or set here to current time
}

#[tauri::command]
pub fn update_transaction_handler(
    db_state: State<'_, DbState>,
    id: String,
    payload: TransactionUpdatePayload,
) -> std::result::Result<(), String> {
    println!(
        "[Rust DEBUG] update_transaction_handler called for ID: {} with payload: {:?}",
        id, payload
    );
    let conn_guard = db_state
        .0
        .lock()
        .map_err(|e| format!("DB lock error: {}", e))?;
    let conn = &*conn_guard;

    let mut set_clauses: Vec<String> = Vec::new();
    let mut params_dynamic: Vec<Box<dyn ToSql>> = Vec::new();

    if let Some(date) = &payload.date {
        set_clauses.push("date = ?".to_string());
        params_dynamic.push(Box::new(date.clone()));
    }
    if let Some(amount) = payload.amount {
        set_clauses.push("amount = ?".to_string());
        params_dynamic.push(Box::new(amount));
    }
    if let Some(currency) = &payload.currency {
        set_clauses.push("currency = ?".to_string());
        params_dynamic.push(Box::new(currency.clone()));
    }
    // For Option<String> fields like description, category, recipient:
    // We want to set them to NULL if an explicit null is passed,
    // or update them if a string is passed.
    // If the key is not in the payload, we don't touch the field.
    if payload.description.is_some() {
        set_clauses.push("description = ?".to_string());
        params_dynamic.push(Box::new(payload.description.clone()));
    }
    if let Some(type_str) = &payload.transaction_type {
        set_clauses.push("type = ?".to_string());
        params_dynamic.push(Box::new(type_str.clone()));
    }
    if payload.category.is_some() {
        set_clauses.push("category = ?".to_string());
        params_dynamic.push(Box::new(payload.category.clone()));
    }
    if let Some(is_chomesh) = payload.is_chomesh {
        set_clauses.push("is_chomesh = ?".to_string());
        params_dynamic.push(Box::new(is_chomesh as i32));
    }

    if payload.recipient.is_some() {
        set_clauses.push("recipient = ?".to_string());
        params_dynamic.push(Box::new(payload.recipient.clone()));
    }
    if let Some(payment_method_opt) = payload.payment_method {
        set_clauses.push("payment_method = ?".to_string());
        params_dynamic.push(Box::new(payment_method_opt));
    }
    if let Some(original_amount) = payload.original_amount {
        set_clauses.push("original_amount = ?".to_string());
        params_dynamic.push(Box::new(original_amount));
    }
    if let Some(original_currency) = &payload.original_currency {
        set_clauses.push("original_currency = ?".to_string());
        params_dynamic.push(Box::new(original_currency.clone()));
    }
    if let Some(conversion_rate) = payload.conversion_rate {
        set_clauses.push("conversion_rate = ?".to_string());
        params_dynamic.push(Box::new(conversion_rate));
    }
    if let Some(conversion_date) = &payload.conversion_date {
        set_clauses.push("conversion_date = ?".to_string());
        params_dynamic.push(Box::new(conversion_date.clone()));
    }
    if let Some(rate_source) = &payload.rate_source {
        set_clauses.push("rate_source = ?".to_string());
        params_dynamic.push(Box::new(rate_source.clone()));
    }

    set_clauses.push("updated_at = CURRENT_TIMESTAMP".to_string());

    if set_clauses.is_empty() {
        // Or, if only updated_at is present, perhaps return Ok(()) if that's considered a valid no-op update.
        return Err("No updatable fields provided.".to_string());
    }

    params_dynamic.push(Box::new(id.clone()));

    let query = format!(
        "UPDATE transactions SET {} WHERE id = ?{}",
        set_clauses.join(", "),
        params_dynamic.len()
    );

    println!("[Rust DEBUG] Update query: {}", query);
    let params_for_rusqlite: Vec<&dyn ToSql> = params_dynamic.iter().map(|p| p.as_ref()).collect();

    match conn.execute(&query, params_for_rusqlite.as_slice()) {
        Ok(0) => Err(format!("Transaction with ID {} not found.", id)), // Changed message
        Ok(affected_rows) => {
            println!(
                "[Rust DEBUG] Successfully updated {} row(s) for ID: {}",
                affected_rows, id
            );
            Ok(())
        }
        Err(e) => {
            let err_msg = format!(
                "[Rust ERROR] Failed to update transaction: {}. Query: {}",
                e, query
            );
            println!("{}", err_msg);
            Err(err_msg)
        }
    }
}

#[tauri::command]
pub fn delete_transaction_handler(
    db_state: State<'_, DbState>,
    transaction_id: String,
) -> std::result::Result<(), String> {
    let conn_guard = db_state
        .0
        .lock()
        .map_err(|e| format!("DB lock error: {}", e))?;
    let conn = &*conn_guard;

    match conn.execute(
        "DELETE FROM transactions WHERE id = ?1",
        params![transaction_id],
    ) {
        Ok(0) => Err(format!(
            "Transaction with ID {} not found or not deleted.",
            transaction_id
        )), // No rows affected
        Ok(_) => Ok(()), // Successfully deleted
        Err(e) => Err(format!("Failed to delete transaction: {}", e)),
    }
}

const BULK_TEXT_VALUE_MAX_LENGTH: usize = 50;
const BULK_DESCRIPTION_MAX_LENGTH: usize = 100;

struct BulkPatch {
    payment_method: Option<Option<String>>,
    category: Option<Option<String>>,
    description: Option<Option<String>>,
    recipient: Option<Option<String>>,
    is_chomesh: Option<bool>,
}

fn validate_bulk_text_value(value: &Option<String>) -> std::result::Result<(), String> {
    if let Some(text) = value {
        if text.chars().count() > BULK_TEXT_VALUE_MAX_LENGTH {
            return Err(format!(
                "Bulk update value exceeds the {} character limit.",
                BULK_TEXT_VALUE_MAX_LENGTH
            ));
        }
    }

    Ok(())
}

fn parse_bulk_patch(updates: &serde_json::Value) -> std::result::Result<BulkPatch, String> {
    let object = updates
        .as_object()
        .ok_or_else(|| "Bulk update requires at least one field.".to_string())?;
    if object.is_empty() {
        return Err("Bulk update requires at least one field.".to_string());
    }

    let mut patch = BulkPatch {
        payment_method: None,
        category: None,
        description: None,
        recipient: None,
        is_chomesh: None,
    };

    for (key, value) in object {
        match key.as_str() {
            "payment_method" => {
                patch.payment_method = Some(parse_bulk_text_field(value, key)?);
            }
            "category" => {
                patch.category = Some(parse_bulk_text_field(value, key)?);
            }
            "description" => {
                patch.description = Some(parse_bulk_description_field(value)?);
            }
            "recipient" => {
                patch.recipient = Some(parse_bulk_text_field(value, key)?);
            }
            "is_chomesh" => {
                patch.is_chomesh = Some(parse_bulk_chomesh_field(value)?);
            }
            _ => return Err(format!("Unsupported bulk update field: {}", key)),
        }
    }

    Ok(patch)
}

fn parse_bulk_text_field(
    value: &serde_json::Value,
    key: &str,
) -> std::result::Result<Option<String>, String> {
    let text = match value {
        serde_json::Value::Null => None,
        serde_json::Value::String(text) => Some(text.clone()),
        _ => {
            return Err(format!(
                "Bulk update field {} must be a string or null.",
                key
            ))
        }
    };
    validate_bulk_text_value(&text)?;
    Ok(text)
}

fn parse_bulk_description_field(
    value: &serde_json::Value,
) -> std::result::Result<Option<String>, String> {
    let text = match value {
        serde_json::Value::Null => None,
        serde_json::Value::String(text) => Some(text.clone()),
        _ => return Err("Bulk update field description must be a string or null.".to_string()),
    };
    if let Some(description) = &text {
        if description.chars().count() > BULK_DESCRIPTION_MAX_LENGTH {
            return Err(format!(
                "Bulk update value exceeds the {} character limit.",
                BULK_DESCRIPTION_MAX_LENGTH
            ));
        }
    }
    Ok(text)
}

fn parse_bulk_chomesh_field(value: &serde_json::Value) -> std::result::Result<bool, String> {
    match value {
        serde_json::Value::Bool(is_chomesh) => Ok(*is_chomesh),
        _ => Err("Bulk chomesh update value must be a boolean.".to_string()),
    }
}

fn push_optional_text_set(
    set_clauses: &mut Vec<String>,
    params: &mut Vec<Box<dyn ToSql>>,
    column: &'static str,
    value: &Option<Option<String>>,
) {
    if let Some(text) = value {
        set_clauses.push(format!("{} = ?", column));
        match text {
            Some(value) => params.push(Box::new(value.clone())),
            None => params.push(Box::new(rusqlite::types::Null)),
        }
    }
}

fn validate_bulk_category_families(
    types: &[String],
    family_of: fn(&str) -> Option<&'static str>,
) -> std::result::Result<(), String> {
    let families: Vec<Option<&str>> = types.iter().map(|row_type| family_of(row_type)).collect();
    if families.iter().any(Option::is_none) {
        return Err(
            "Bulk category update requires one income or expense category family".to_string(),
        );
    }
    let unique_families: HashSet<&str> = families.into_iter().flatten().collect();
    if unique_families.len() != 1 {
        return Err(
            "Bulk category update requires one income or expense category family".to_string(),
        );
    }
    Ok(())
}

fn is_recipient_family(transaction_type: &str) -> bool {
    matches!(transaction_type, "donation" | "non_tithe_donation")
}

fn is_chomesh_bulk_type(transaction_type: &str) -> bool {
    matches!(
        transaction_type,
        "income" | "donation" | "recognized-expense"
    )
}

fn validate_bulk_recipient_family(
    types: &[String],
    entity: &str,
) -> std::result::Result<(), String> {
    if types.iter().all(|row_type| is_recipient_family(row_type)) {
        Ok(())
    } else {
        Err(format!(
            "Bulk recipient update requires all {} to be donations.",
            entity
        ))
    }
}

fn validate_bulk_chomesh_types(types: &[String], entity: &str) -> std::result::Result<(), String> {
    let first_type = types.first().map(String::as_str);
    if let Some(shared_type) = first_type {
        if is_chomesh_bulk_type(shared_type) && types.iter().all(|row_type| row_type == shared_type)
        {
            return Ok(());
        }
    }

    Err(format!(
        "Bulk chomesh update requires every {} to have the same allowed type.",
        entity
    ))
}

fn validate_bulk_ids(ids: &[String]) -> std::result::Result<(), String> {
    if ids.is_empty() {
        return Err("ids must not be empty".to_string());
    }

    let mut seen = HashSet::new();
    for id in ids {
        let normalized = id.trim();
        if normalized.is_empty()
            || normalized.eq_ignore_ascii_case("null")
            || normalized.eq_ignore_ascii_case("undefined")
        {
            return Err("ids must not contain empty or null-like values".to_string());
        }
        if !seen.insert(normalized.to_string()) {
            return Err(format!("duplicate id: {}", normalized));
        }
    }

    Ok(())
}

fn placeholders(count: usize) -> String {
    std::iter::repeat("?")
        .take(count)
        .collect::<Vec<_>>()
        .join(", ")
}

fn id_params(ids: &[String]) -> Vec<&dyn ToSql> {
    ids.iter().map(|id| id as &dyn ToSql).collect()
}

fn transaction_category_family(transaction_type: &str) -> Option<&'static str> {
    match transaction_type {
        "income" | "exempt-income" => Some("income"),
        "expense" | "recognized-expense" => Some("expense"),
        _ => None,
    }
}

#[tauri::command]
pub fn bulk_delete_transactions_handler(
    db_state: State<'_, DbState>,
    ids: Vec<String>,
) -> std::result::Result<usize, String> {
    validate_bulk_ids(&ids)?;

    let mut conn_guard = db_state
        .0
        .lock()
        .map_err(|e| format!("DB lock error: {}", e))?;
    let tx = conn_guard
        .transaction()
        .map_err(|e| format!("Failed to start transaction: {}", e))?;
    let in_clause = placeholders(ids.len());

    let matched: usize = tx
        .query_row(
            &format!(
                "SELECT COUNT(*) FROM transactions WHERE id IN ({})",
                in_clause
            ),
            id_params(&ids).as_slice(),
            |row| row.get(0),
        )
        .map_err(|e| format!("Failed to count transactions: {}", e))?;
    if matched != ids.len() {
        return Err("One or more transactions were not found".to_string());
    }

    let affected = tx
        .execute(
            &format!("DELETE FROM transactions WHERE id IN ({})", in_clause),
            id_params(&ids).as_slice(),
        )
        .map_err(|e| format!("Failed to delete transactions: {}", e))?;
    if affected != ids.len() {
        return Err(format!(
            "Expected to delete {} transactions, deleted {}",
            ids.len(),
            affected
        ));
    }

    tx.commit()
        .map_err(|e| format!("Failed to commit transaction: {}", e))?;
    Ok(affected)
}

#[tauri::command]
pub fn bulk_update_transactions_handler(
    db_state: State<'_, DbState>,
    ids: Vec<String>,
    updates: serde_json::Value,
) -> std::result::Result<usize, String> {
    validate_bulk_ids(&ids)?;
    let patch = parse_bulk_patch(&updates)?;

    let mut conn_guard = db_state
        .0
        .lock()
        .map_err(|e| format!("DB lock error: {}", e))?;
    let tx = conn_guard
        .transaction()
        .map_err(|e| format!("Failed to start transaction: {}", e))?;
    let in_clause = placeholders(ids.len());

    let matched: usize = tx
        .query_row(
            &format!(
                "SELECT COUNT(*) FROM transactions WHERE id IN ({})",
                in_clause
            ),
            id_params(&ids).as_slice(),
            |row| row.get(0),
        )
        .map_err(|e| format!("Failed to count transactions: {}", e))?;
    if matched != ids.len() {
        return Err("One or more transactions were not found".to_string());
    }

    let initial_balance_count: usize = tx
        .query_row(
            &format!(
                "SELECT COUNT(*) FROM transactions WHERE id IN ({}) AND type = 'initial_balance'",
                in_clause
            ),
            id_params(&ids).as_slice(),
            |row| row.get(0),
        )
        .map_err(|e| format!("Failed to validate transaction type: {}", e))?;
    if initial_balance_count > 0 {
        return Err("initial_balance transactions cannot be bulk updated".to_string());
    }

    let types = {
        let mut stmt = tx
            .prepare(&format!(
                "SELECT type FROM transactions WHERE id IN ({})",
                in_clause
            ))
            .map_err(|e| format!("Failed to prepare type validation: {}", e))?;
        let mapped = stmt
            .query_map(id_params(&ids).as_slice(), |row| row.get(0))
            .map_err(|e| format!("Failed to validate transaction types: {}", e))?;
        let types = mapped
            .collect::<RusqliteResult<Vec<String>>>()
            .map_err(|e| format!("Failed to read transaction types: {}", e))?;
        types
    };

    if patch.category.is_some() {
        validate_bulk_category_families(&types, transaction_category_family)?;
    }
    if patch.recipient.is_some() {
        validate_bulk_recipient_family(&types, "transactions")?;
    }
    if patch.is_chomesh.is_some() {
        validate_bulk_chomesh_types(&types, "transaction")?;
    }

    let mut set_clauses = Vec::new();
    let mut params: Vec<Box<dyn ToSql>> = Vec::new();
    push_optional_text_set(
        &mut set_clauses,
        &mut params,
        "payment_method",
        &patch.payment_method,
    );
    push_optional_text_set(&mut set_clauses, &mut params, "category", &patch.category);
    push_optional_text_set(
        &mut set_clauses,
        &mut params,
        "description",
        &patch.description,
    );
    push_optional_text_set(&mut set_clauses, &mut params, "recipient", &patch.recipient);
    if let Some(is_chomesh) = patch.is_chomesh {
        set_clauses.push("is_chomesh = ?".to_string());
        params.push(Box::new(is_chomesh));
    }
    set_clauses.push("updated_at = CURRENT_TIMESTAMP".to_string());

    for id in &ids {
        params.push(Box::new(id.clone()));
    }

    let params_slice: Vec<&dyn ToSql> = params.iter().map(|param| param.as_ref()).collect();
    let affected = tx
        .execute(
            &format!(
                "UPDATE transactions SET {} WHERE id IN ({})",
                set_clauses.join(", "),
                in_clause
            ),
            params_slice.as_slice(),
        )
        .map_err(|e| format!("Failed to update transactions: {}", e))?;
    if affected != ids.len() {
        return Err(format!(
            "Expected to update {} transactions, updated {}",
            ids.len(),
            affected
        ));
    }

    tx.commit()
        .map_err(|e| format!("Failed to commit transaction: {}", e))?;
    Ok(affected)
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ExportFiltersPayload {
    search: Option<String>,
    date_from: Option<String>,
    date_to: Option<String>,
    types: Option<Vec<String>>,
    payment_methods: Option<Vec<String>>,
    show_only: Option<String>,
    recurring_statuses: Option<Vec<String>>,
    recurring_frequencies: Option<Vec<String>>,
}

#[tauri::command]
pub fn export_transactions_handler(
    db_state: State<'_, DbState>,
    filters: ExportFiltersPayload,
) -> std::result::Result<Vec<TransactionForTable>, String> {
    println!(
        "[Rust DEBUG] export_transactions_handler called with filters: {:?}",
        filters
    );

    let conn_guard = db_state
        .0
        .lock()
        .map_err(|e| format!("[Rust ERROR] DB lock error: {}", e))?;
    let conn = &*conn_guard;

    let base_query = "
        SELECT 
            t.id, t.user_id, t.date, t.amount, t.currency, t.description, 
            t.type, t.category, t.is_chomesh, 
            t.recipient, t.payment_method, t.created_at, t.updated_at, t.source_recurring_id,
            t.occurrence_number,
            t.original_amount, t.original_currency, t.conversion_rate, t.conversion_date, t.rate_source,
            rt.status as recurring_status,
            rt.frequency as recurring_frequency,
            rt.execution_count as recurring_execution_count,
            rt.total_occurrences as recurring_total_occurrences,
            rt.day_of_month as recurring_day_of_month_def,
            rt.start_date as recurring_start_date,
            rt.next_due_date as recurring_next_due_date,
            rt.calendar_type as recurring_calendar_type,
            rt.anchor_month_code as recurring_anchor_month_code
        FROM transactions t
        LEFT JOIN recurring_transactions rt ON t.source_recurring_id = rt.id
    ";

    let mut where_clauses: Vec<String> = Vec::new();
    let mut sql_params_dynamic: Vec<Box<dyn ToSql>> = Vec::new();
    let mut current_param_idx = 1;

    if let Some(search_term) = &filters.search {
        if !search_term.is_empty() {
            where_clauses.push(format!("(LOWER(t.description) LIKE LOWER(?{0}) OR LOWER(t.category) LIKE LOWER(?{0}) OR LOWER(t.recipient) LIKE LOWER(?{0}) OR LOWER(t.payment_method) LIKE LOWER(?{0}))", current_param_idx));
            sql_params_dynamic.push(Box::new(format!("%{}%", search_term)));
            current_param_idx += 1;
        }
    }

    if let Some(date_from) = &filters.date_from {
        if !date_from.is_empty() {
            where_clauses.push(format!("t.date >= ?{}", current_param_idx));
            sql_params_dynamic.push(Box::new(date_from.clone()));
            current_param_idx += 1;
        }
    }
    if let Some(date_to) = &filters.date_to {
        if !date_to.is_empty() {
            where_clauses.push(format!("t.date <= ?{}", current_param_idx));
            sql_params_dynamic.push(Box::new(date_to.clone()));
            current_param_idx += 1;
        }
    }

    if let Some(types) = &filters.types {
        if !types.is_empty() {
            let placeholders: Vec<String> = (0..types.len())
                .map(|i| format!("?{}", current_param_idx + i))
                .collect();
            where_clauses.push(format!("t.type IN ({})", placeholders.join(", ")));
            for t_type in types {
                sql_params_dynamic.push(Box::new(t_type.clone()));
            }
            current_param_idx += types.len();
        }
    }

    if let Some(payment_methods) = &filters.payment_methods {
        if !payment_methods.is_empty() {
            let placeholders: Vec<String> = (0..payment_methods.len())
                .map(|i| format!("?{}", current_param_idx + i))
                .collect();
            where_clauses.push(format!("t.payment_method IN ({})", placeholders.join(", ")));
            for method in payment_methods {
                sql_params_dynamic.push(Box::new(method.clone()));
            }
            current_param_idx += payment_methods.len();
        }
    }

    // --- Apply Recurring Transaction Filters for Export ---
    if let Some(show_only) = &filters.show_only {
        match show_only.as_str() {
            "recurring" => {
                where_clauses.push("t.source_recurring_id IS NOT NULL".to_string());
            }
            "regular" => {
                where_clauses.push("t.source_recurring_id IS NULL".to_string());
            }
            _ => {} // "all" or any other value means no filter on this
        }
    }

    if let Some(statuses) = &filters.recurring_statuses {
        if !statuses.is_empty() {
            let placeholders: Vec<String> = (0..statuses.len())
                .map(|i| format!("?{}", current_param_idx + i))
                .collect();
            where_clauses.push(format!("rt.status IN ({})", placeholders.join(", ")));
            for status in statuses {
                sql_params_dynamic.push(Box::new(status.clone()));
            }
            current_param_idx += statuses.len();
        }
    }

    if let Some(frequencies) = &filters.recurring_frequencies {
        if !frequencies.is_empty() {
            let placeholders: Vec<String> = (0..frequencies.len())
                .map(|i| format!("?{}", current_param_idx + i))
                .collect();
            where_clauses.push(format!("rt.frequency IN ({})", placeholders.join(", ")));
            for freq in frequencies {
                sql_params_dynamic.push(Box::new(freq.clone()));
            }
        }
    }

    let mut final_query = base_query.to_string();
    if !where_clauses.is_empty() {
        final_query.push_str(" WHERE ");
        final_query.push_str(&where_clauses.join(" AND "));
    }

    final_query.push_str(" ORDER BY t.date DESC, t.created_at DESC");

    println!("[Rust DEBUG] Export query: {}", final_query);

    let params_for_rusqlite: Vec<&dyn ToSql> =
        sql_params_dynamic.iter().map(|p| p.as_ref()).collect();

    let mut stmt = conn
        .prepare(&final_query)
        .map_err(|e| format!("[Rust ERROR] Failed to prepare statement: {}", e))?;

    let transactions_iter = stmt
        .query_map(params_for_rusqlite.as_slice(), |row| {
            let transaction = crate::models::Transaction::from_row(row)?;
            let recurring_info = match row.get::<_, Option<String>>("recurring_status")? {
                Some(status) => Some(RecurringInfo {
                    status,
                    frequency: row.get("recurring_frequency")?,
                    execution_count: row.get("recurring_execution_count")?,
                    total_occurrences: row.get("recurring_total_occurrences").ok(),
                    day_of_month: row.get("recurring_day_of_month_def")?,
                    start_date: row.get("recurring_start_date")?,
                    next_due_date: row.get("recurring_next_due_date")?,
                    calendar_type: row.get("recurring_calendar_type")?,
                    anchor_month_code: row.get("recurring_anchor_month_code")?,
                }),
                None => None,
            };
            Ok(TransactionForTable {
                transaction,
                recurring_info,
            })
        })
        .map_err(|e| {
            format!(
                "[Rust ERROR] Failed to query transactions for export: {}",
                e
            )
        })?;

    let mut transactions_vec = Vec::new();
    for transaction_result in transactions_iter {
        transactions_vec.push(transaction_result.map_err(|e| {
            format!(
                "[Rust ERROR] Failed to map transaction row for export: {}",
                e
            )
        })?);
    }

    println!(
        "[Rust DEBUG] Export successful. Found {} transactions.",
        transactions_vec.len()
    );
    Ok(transactions_vec)
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TableFiltersPayload {
    search: Option<String>,
    date_from: Option<String>,
    date_to: Option<String>,
    types: Option<Vec<String>>,
    payment_methods: Option<Vec<String>>,
    // Filters for recurring transactions
    show_only: Option<String>,
    recurring_statuses: Option<Vec<String>>,
    recurring_frequencies: Option<Vec<String>>,
}

#[derive(Deserialize, Debug)]
pub struct TablePaginationPayload {
    page: usize,  // Current page number (1-indexed from frontend)
    limit: usize, // Items per page
}

#[derive(Deserialize, Debug)]
pub struct TableSortingPayload {
    field: String,     // Field to sort by (e.g., "date", "amount")
    direction: String, // "asc" or "desc"
}

#[derive(Deserialize, Debug)]
pub struct GetFilteredTransactionsArgs {
    filters: TableFiltersPayload,
    pagination: TablePaginationPayload,
    sorting: TableSortingPayload,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PaginatedTransactionsResponse {
    transactions: Vec<TransactionForTable>,
    total_count: i64,
}

#[tauri::command]
pub fn get_filtered_transactions_handler(
    db_state: State<'_, DbState>,
    args: GetFilteredTransactionsArgs,
) -> std::result::Result<PaginatedTransactionsResponse, String> {
    let filters = args.filters;
    let pagination = args.pagination;
    let sorting = args.sorting;

    println!("[Rust DEBUG] get_filtered_transactions_handler called with filters: {:?}, pagination: {:?}, sorting: {:?}", filters, pagination, sorting);

    let conn_guard = db_state
        .0
        .lock()
        .map_err(|e| format!("[Rust ERROR] DB lock error: {}", e))?;
    let conn = &*conn_guard;

    let base_select = "
        SELECT 
            t.id, t.user_id, t.date, t.amount, t.currency, t.description, 
            t.type, t.category, t.is_chomesh, 
            t.recipient, t.payment_method, t.created_at, t.updated_at, t.source_recurring_id,
            t.occurrence_number,
            t.original_amount, t.original_currency, t.conversion_rate, t.conversion_date, t.rate_source,
            rt.status as recurring_status,
            rt.frequency as recurring_frequency,
            rt.execution_count as recurring_execution_count,
            rt.total_occurrences as recurring_total_occurrences,
            rt.day_of_month as recurring_day_of_month_def,
            rt.start_date as recurring_start_date,
            rt.next_due_date as recurring_next_due_date,
            rt.calendar_type as recurring_calendar_type,
            rt.anchor_month_code as recurring_anchor_month_code
    ";
    let base_from = "
        FROM transactions t
        LEFT JOIN recurring_transactions rt ON t.source_recurring_id = rt.id
    ";

    let mut where_clauses: Vec<String> = Vec::new();
    let mut sql_params_dynamic: Vec<Box<dyn ToSql>> = Vec::new();
    let mut current_param_idx = 1;

    if let Some(search_term) = &filters.search {
        if !search_term.is_empty() {
            where_clauses.push(format!("(LOWER(t.description) LIKE LOWER(?{0}) OR LOWER(t.category) LIKE LOWER(?{0}) OR LOWER(t.recipient) LIKE LOWER(?{0}) OR LOWER(t.payment_method) LIKE LOWER(?{0}))", current_param_idx));
            sql_params_dynamic.push(Box::new(format!("%{}%", search_term)));
            current_param_idx += 1;
        }
    }

    if let Some(date_from) = &filters.date_from {
        if !date_from.is_empty() {
            where_clauses.push(format!("t.date >= ?{}", current_param_idx));
            sql_params_dynamic.push(Box::new(date_from.clone()));
            current_param_idx += 1;
        }
    }
    if let Some(date_to) = &filters.date_to {
        if !date_to.is_empty() {
            where_clauses.push(format!("t.date <= ?{}", current_param_idx));
            sql_params_dynamic.push(Box::new(date_to.clone()));
            current_param_idx += 1;
        }
    }

    if let Some(types) = &filters.types {
        if !types.is_empty() {
            let placeholders: Vec<String> = (0..types.len())
                .map(|i| format!("?{}", current_param_idx + i))
                .collect();
            where_clauses.push(format!("t.type IN ({})", placeholders.join(", ")));
            for t_type in types {
                sql_params_dynamic.push(Box::new(t_type.clone()));
            }
            current_param_idx += types.len();
        }
    }

    if let Some(payment_methods) = &filters.payment_methods {
        if !payment_methods.is_empty() {
            let placeholders: Vec<String> = (0..payment_methods.len())
                .map(|i| format!("?{}", current_param_idx + i))
                .collect();
            where_clauses.push(format!("t.payment_method IN ({})", placeholders.join(", ")));
            for method in payment_methods {
                sql_params_dynamic.push(Box::new(method.clone()));
            }
            current_param_idx += payment_methods.len();
        }
    }

    // --- New Recurring Transaction Filters ---
    if let Some(show_only) = &filters.show_only {
        match show_only.as_str() {
            "recurring" => {
                where_clauses.push("t.source_recurring_id IS NOT NULL".to_string());
            }
            "regular" => {
                where_clauses.push("t.source_recurring_id IS NULL".to_string());
            }
            _ => {} // "all" or any other value means no filter
        }
    }

    if let Some(statuses) = &filters.recurring_statuses {
        if !statuses.is_empty() {
            let placeholders: Vec<String> = (0..statuses.len())
                .map(|i| format!("?{}", current_param_idx + i))
                .collect();
            where_clauses.push(format!("rt.status IN ({})", placeholders.join(", ")));
            for status in statuses {
                sql_params_dynamic.push(Box::new(status.clone()));
            }
            current_param_idx += statuses.len();
        }
    }

    if let Some(frequencies) = &filters.recurring_frequencies {
        if !frequencies.is_empty() {
            let placeholders: Vec<String> = (0..frequencies.len())
                .map(|i| format!("?{}", current_param_idx + i))
                .collect();
            where_clauses.push(format!("rt.frequency IN ({})", placeholders.join(", ")));
            for frequency in frequencies {
                sql_params_dynamic.push(Box::new(frequency.clone()));
            }
            current_param_idx += frequencies.len();
        }
    }

    let where_clause_str = if !where_clauses.is_empty() {
        format!(" WHERE {}", where_clauses.join(" AND "))
    } else {
        "".to_string()
    };

    let query_string_for_count = format!("SELECT COUNT(t.id) {} {}", base_from, where_clause_str);

    println!("[Rust DEBUG] Count Query: {}", query_string_for_count);
    let params_for_rusqlite: Vec<&dyn ToSql> =
        sql_params_dynamic.iter().map(|p| p.as_ref()).collect();

    let total_count: i64 = conn
        .query_row(
            &query_string_for_count,
            params_for_rusqlite.as_slice(),
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())?;

    println!("[Rust DEBUG] Total count: {}", total_count);

    sql_params_dynamic.push(Box::new(pagination.limit));
    sql_params_dynamic.push(Box::new((pagination.page - 1) * pagination.limit));

    // Map frontend field names to proper table-qualified column names
    let sort_field = match sorting.field.as_str() {
        "date" => "t.date",
        "amount" => "t.amount",
        "description" => "t.description",
        "currency" => "t.currency",
        "type" => "t.type",
        "category" => "t.category",
        "recipient" => "t.recipient",
        "payment_method" => "t.payment_method",
        "is_chomesh" => "t.is_chomesh",
        "created_at" => "t.created_at",
        "updated_at" => "t.updated_at",
        _ => "t.created_at", // Default fallback
    };

    // Whitelist the sort direction — like sort_field above, user input must
    // never be interpolated into the SQL string (defaults to ASC).
    let sort_direction = if sorting.direction.eq_ignore_ascii_case("desc") {
        "DESC"
    } else {
        "ASC"
    };

    // created_at DESC, then id DESC, after every chosen column (including date).
    // Both tiebreakers are fixed literals, never user text. No NULLS clause:
    // SQLite keeps its default (NULLs first on ASC, last on DESC).
    let query_string_for_data = format!(
        "{} {} {} ORDER BY {} {}, t.created_at DESC, t.id DESC LIMIT ?{} OFFSET ?{}",
        base_select,
        base_from,
        where_clause_str,
        sort_field,
        sort_direction,
        current_param_idx,
        current_param_idx + 1
    );

    println!("[Rust DEBUG] Data Query: {}", query_string_for_data);
    let params_for_rusqlite: Vec<&dyn ToSql> =
        sql_params_dynamic.iter().map(|p| p.as_ref()).collect();

    let mut stmt = conn
        .prepare(&query_string_for_data)
        .map_err(|e| e.to_string())?;
    let transactions_iter = stmt
        .query_map(params_for_rusqlite.as_slice(), |row| {
            let recurring_status: Option<String> = row.get("recurring_status")?;

            let recurring_info = if recurring_status.is_some() {
                Some(RecurringInfo {
                    status: recurring_status.unwrap(),
                    frequency: row.get("recurring_frequency")?,
                    execution_count: row.get("recurring_execution_count")?,
                    total_occurrences: row.get("recurring_total_occurrences")?,
                    day_of_month: row.get("recurring_day_of_month_def")?,
                    start_date: row.get("recurring_start_date")?,
                    next_due_date: row.get("recurring_next_due_date")?,
                    calendar_type: row.get("recurring_calendar_type")?,
                    anchor_month_code: row.get("recurring_anchor_month_code")?,
                })
            } else {
                None
            };

            Ok(TransactionForTable {
                transaction: Transaction::from_row(row)?,
                recurring_info,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut transactions = Vec::new();
    for tr in transactions_iter {
        transactions.push(tr.map_err(|e| e.to_string())?);
    }

    println!(
        "[Rust DEBUG] Number of transactions fetched: {}",
        transactions.len()
    );
    println!("[Rust DEBUG] Returning PaginatedTransactionsResponse: total_count: {}, transactions_count: {}", total_count, transactions.len());

    Ok(PaginatedTransactionsResponse {
        transactions,
        total_count,
    })
}

#[tauri::command]
pub fn get_transactions_count(db_state: State<'_, DbState>) -> std::result::Result<i64, String> {
    let conn_guard = db_state.0.lock().map_err(|e| e.to_string())?;
    let conn = &*conn_guard;

    // Use count with limit 1 logic for maximum speed if we just need existence,
    // but here we return actual count as requested. For existence check:
    // SELECT 1 FROM transactions LIMIT 1

    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM transactions", [], |row| row.get(0))
        .map_err(|e| e.to_string())?;

    Ok(count)
}

/// Shared INSERT for `transactions` (used by `add_transaction` and bulk import).
pub(crate) fn insert_transaction_row(
    conn: &rusqlite::Connection,
    transaction: &Transaction,
) -> RusqliteResult<()> {
    conn.execute(
        "INSERT INTO transactions (id, user_id, date, amount, currency, description, type, category, is_chomesh, recipient, payment_method, created_at, updated_at, source_recurring_id, occurrence_number, original_amount, original_currency, conversion_rate, conversion_date, rate_source)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20)",
        params![
            &transaction.id,
            &transaction.user_id,
            &transaction.date,
            &transaction.amount,
            &transaction.currency,
            &transaction.description,
            &transaction.transaction_type,
            &transaction.category,
            &transaction.is_chomesh.map(|b| b as i32),
            &transaction.recipient,
            &transaction.payment_method,
            &transaction.created_at,
            &transaction.updated_at,
            &transaction.source_recurring_id,
            &transaction.occurrence_number,
            &transaction.original_amount,
            &transaction.original_currency,
            &transaction.conversion_rate,
            &transaction.conversion_date,
            &transaction.rate_source,
        ],
    )?;
    Ok(())
}

#[tauri::command]
pub async fn add_transaction(
    db: State<'_, DbState>,
    transaction: Transaction,
) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    insert_transaction_row(&conn, &transaction).map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(Serialize)]
pub struct LastKnownRate {
    pub rate: f64,
    pub conversion_date: Option<String>,
}

#[tauri::command]
pub fn get_last_known_rate(
    db_state: State<'_, DbState>,
    from_currency: String,
    to_currency: String,
) -> std::result::Result<Option<LastKnownRate>, String> {
    let conn_guard = db_state.0.lock().map_err(|e| e.to_string())?;
    let conn = &*conn_guard;

    // We want the latest transaction that has a conversion rate for this pair.
    // The `transactions` table has `original_currency` and `currency` (which is the target, usually default).
    // So we look for `original_currency = from` and `currency = to`.
    // And `conversion_rate` IS NOT NULL.
    // `conversion_date` already exists on the table; return it when the row has one.

    let query = "
        SELECT conversion_rate, conversion_date
        FROM transactions 
        WHERE original_currency = ?1 AND currency = ?2 AND conversion_rate IS NOT NULL
        ORDER BY date DESC, created_at DESC 
        LIMIT 1
    ";

    let mut stmt = conn.prepare(query).map_err(|e| e.to_string())?;
    let mut rows = stmt
        .query(params![from_currency, to_currency])
        .map_err(|e| e.to_string())?;

    if let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let rate: f64 = row.get(0).map_err(|e| e.to_string())?;
        let conversion_date: Option<String> = row.get(1).map_err(|e| e.to_string())?;
        Ok(Some(LastKnownRate {
            rate,
            conversion_date,
        }))
    } else {
        Ok(None)
    }
}

/// Get distinct categories that the user has used for a specific transaction type.
/// This is used to populate the category combobox with user-defined categories
/// in addition to the predefined ones.
///
/// Includes derived types: income includes exempt-income, expense includes
/// recognized-expense, donation includes non_tithe_donation.
#[tauri::command]
pub fn get_distinct_categories(
    db_state: State<'_, DbState>,
    transaction_type: String,
) -> std::result::Result<Vec<String>, String> {
    let conn_guard = db_state.0.lock().map_err(|e| e.to_string())?;
    let conn = &*conn_guard;

    // Map base type to include derived types
    // This ensures categories are shared across base and derived types
    let types_to_query: Vec<&str> = match transaction_type.as_str() {
        "income" => vec!["income", "exempt-income"],
        "expense" => vec!["expense", "recognized-expense"],
        "donation" => vec!["donation", "non_tithe_donation"],
        _ => vec![transaction_type.as_str()],
    };

    // Build query with IN clause for multiple types
    let placeholders: Vec<String> = (1..=types_to_query.len())
        .map(|i| format!("?{}", i))
        .collect();
    let query = format!(
        "SELECT DISTINCT category 
         FROM transactions 
         WHERE type IN ({}) AND category IS NOT NULL AND category != ''
         ORDER BY category",
        placeholders.join(", ")
    );

    let mut stmt = conn.prepare(&query).map_err(|e| e.to_string())?;

    // Convert types to rusqlite params
    let params: Vec<&dyn rusqlite::ToSql> = types_to_query
        .iter()
        .map(|s| s as &dyn rusqlite::ToSql)
        .collect();

    let categories_iter = stmt
        .query_map(params.as_slice(), |row| row.get::<_, String>(0))
        .map_err(|e| e.to_string())?;

    let mut categories = Vec::new();
    for category_result in categories_iter {
        categories.push(category_result.map_err(|e| e.to_string())?);
    }

    println!(
        "[Rust DEBUG] get_distinct_categories for type '{}' (querying {:?}): found {} categories",
        transaction_type,
        types_to_query,
        categories.len()
    );

    Ok(categories)
}

/// Get distinct payment methods that the user has used.
#[tauri::command]
pub fn get_distinct_payment_methods(
    db_state: State<'_, DbState>,
) -> std::result::Result<Vec<String>, String> {
    let conn_guard = db_state.0.lock().map_err(|e| e.to_string())?;
    let conn = &*conn_guard;

    let query = "
        SELECT DISTINCT payment_method
        FROM transactions
        WHERE payment_method IS NOT NULL AND payment_method != ''
        ORDER BY payment_method
    ";

    let mut stmt = conn.prepare(query).map_err(|e| e.to_string())?;
    let methods_iter = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| e.to_string())?;

    let mut methods = Vec::new();
    for method_result in methods_iter {
        methods.push(method_result.map_err(|e| e.to_string())?);
    }

    println!(
        "[Rust DEBUG] get_distinct_payment_methods: found {} methods",
        methods.len()
    );

    Ok(methods)
}

// ---------------------------------------------------------------------------
// Characterization tests for get_filtered_transactions_handler.
// They pin the CURRENT filter/sort/pagination behavior against an in-memory
// SQLite DB, as a safety net before any refactor of the WHERE-clause building.
// Test-only code: compiled exclusively under `cargo test`.
// ---------------------------------------------------------------------------
#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;
    use serde_json::json;
    use std::sync::Mutex;
    use tauri::Manager;

    fn test_db() -> Connection {
        let conn = Connection::open_in_memory().expect("in-memory db");
        conn.execute_batch(
            "CREATE TABLE transactions (
                id TEXT PRIMARY KEY, user_id TEXT, date TEXT NOT NULL, amount REAL NOT NULL,
                currency TEXT NOT NULL, description TEXT, type TEXT NOT NULL, category TEXT,
                is_chomesh INTEGER, recipient TEXT, payment_method TEXT, created_at TEXT,
                updated_at TEXT, source_recurring_id TEXT, occurrence_number INTEGER,
                original_amount REAL, original_currency TEXT, conversion_rate REAL,
                conversion_date TEXT, rate_source TEXT
            );
            CREATE TABLE recurring_transactions (
                id TEXT PRIMARY KEY, user_id TEXT, status TEXT NOT NULL DEFAULT 'active',
                start_date TEXT NOT NULL, next_due_date TEXT NOT NULL,
                frequency TEXT NOT NULL DEFAULT 'monthly',
                calendar_type TEXT NOT NULL DEFAULT 'gregorian',
                anchor_month_code TEXT,
                day_of_month INTEGER NOT NULL,
                total_occurrences INTEGER, execution_count INTEGER NOT NULL DEFAULT 0,
                description TEXT, amount REAL NOT NULL, currency TEXT NOT NULL,
                type TEXT NOT NULL, category TEXT, is_chomesh INTEGER, recipient TEXT,
                payment_method TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
                original_amount REAL, original_currency TEXT, conversion_rate REAL,
                conversion_date TEXT, rate_source TEXT
            );",
        )
        .expect("schema");

        conn.execute_batch(
            "INSERT INTO recurring_transactions
                (id, status, start_date, next_due_date, frequency, day_of_month,
                 execution_count, amount, currency, type, created_at, updated_at)
             VALUES ('rec1', 'active', '2024-01-01', '2024-04-01', 'monthly', 1,
                 3, 30.0, 'ILS', 'donation', '2024-01-01', '2024-01-01');

             INSERT INTO transactions
                (id, date, amount, currency, description, type, category, is_chomesh,
                 payment_method, created_at)
             VALUES ('t1', '2024-01-10', 100.0, 'ILS', 'משכורת ינואר', 'income', 'salary', 1,
                 'cash', '2024-01-10T10:00:00Z');

             INSERT INTO transactions
                (id, date, amount, currency, description, type, category,
                 payment_method, created_at)
             VALUES ('t2', '2024-02-15', 50.0, 'ILS', 'מכולת שכונתית', 'expense', 'food',
                 'credit', '2024-02-15T10:00:00Z');

             INSERT INTO transactions
                (id, date, amount, currency, description, type, recipient,
                 payment_method, created_at, source_recurring_id)
             VALUES ('t3', '2024-03-01', 30.0, 'ILS', 'תרומה חודשית', 'donation', 'ישיבה',
                 'cash', '2024-03-01T10:00:00Z', 'rec1');",
        )
        .expect("seed");
        conn
    }

    fn mock_app() -> tauri::App<tauri::test::MockRuntime> {
        let app = tauri::test::mock_app();
        app.manage(crate::DbState(Mutex::new(test_db())));
        app
    }

    fn args(filters: serde_json::Value, sorting: serde_json::Value) -> GetFilteredTransactionsArgs {
        serde_json::from_value(json!({
            "filters": filters,
            "pagination": { "page": 1, "limit": 50 },
            "sorting": sorting,
        }))
        .expect("valid args")
    }

    fn run(
        app: &tauri::App<tauri::test::MockRuntime>,
        filters: serde_json::Value,
        sorting: serde_json::Value,
    ) -> PaginatedTransactionsResponse {
        get_filtered_transactions_handler(app.state::<crate::DbState>(), args(filters, sorting))
            .expect("handler ok")
    }

    fn default_sort() -> serde_json::Value {
        json!({ "field": "date", "direction": "asc" })
    }

    fn ids(res: &PaginatedTransactionsResponse) -> Vec<String> {
        res.transactions
            .iter()
            .map(|t| t.transaction.id.clone())
            .collect()
    }

    #[test]
    fn no_filters_returns_everything() {
        let app = mock_app();
        let res = run(&app, json!({}), default_sort());
        assert_eq!(res.total_count, 3);
        assert_eq!(ids(&res), vec!["t1", "t2", "t3"]);
    }

    #[test]
    fn search_matches_description_and_recipient() {
        let app = mock_app();
        let by_desc = run(&app, json!({ "search": "מכולת" }), default_sort());
        assert_eq!(ids(&by_desc), vec!["t2"]);

        let by_recipient = run(&app, json!({ "search": "ישיבה" }), default_sort());
        assert_eq!(ids(&by_recipient), vec!["t3"]);

        let no_match = run(&app, json!({ "search": "לא-קיים" }), default_sort());
        assert_eq!(no_match.total_count, 0);
    }

    #[test]
    fn empty_search_is_ignored() {
        let app = mock_app();
        let res = run(&app, json!({ "search": "" }), default_sort());
        assert_eq!(res.total_count, 3);
    }

    #[test]
    fn date_range_filters_inclusively() {
        let app = mock_app();
        let from_feb = run(&app, json!({ "dateFrom": "2024-02-01" }), default_sort());
        assert_eq!(ids(&from_feb), vec!["t2", "t3"]);

        let feb_only = run(
            &app,
            json!({ "dateFrom": "2024-02-01", "dateTo": "2024-02-29" }),
            default_sort(),
        );
        assert_eq!(ids(&feb_only), vec!["t2"]);

        // boundaries are inclusive
        let exact = run(
            &app,
            json!({ "dateFrom": "2024-01-10", "dateTo": "2024-01-10" }),
            default_sort(),
        );
        assert_eq!(ids(&exact), vec!["t1"]);
    }

    #[test]
    fn filters_by_types_and_payment_methods() {
        let app = mock_app();
        let types = run(
            &app,
            json!({ "types": ["income", "donation"] }),
            default_sort(),
        );
        assert_eq!(ids(&types), vec!["t1", "t3"]);

        let cash = run(&app, json!({ "paymentMethods": ["cash"] }), default_sort());
        assert_eq!(ids(&cash), vec!["t1", "t3"]);

        let combined = run(
            &app,
            json!({ "types": ["donation"], "paymentMethods": ["cash"] }),
            default_sort(),
        );
        assert_eq!(ids(&combined), vec!["t3"]);
    }

    #[test]
    fn show_only_recurring_vs_regular() {
        let app = mock_app();
        let recurring = run(&app, json!({ "showOnly": "recurring" }), default_sort());
        assert_eq!(ids(&recurring), vec!["t3"]);
        let info = recurring.transactions[0]
            .recurring_info
            .as_ref()
            .expect("joined recurring info");
        assert_eq!(info.frequency, "monthly");
        assert_eq!(info.status, "active");

        let regular = run(&app, json!({ "showOnly": "regular" }), default_sort());
        assert_eq!(ids(&regular), vec!["t1", "t2"]);

        let all = run(&app, json!({ "showOnly": "all" }), default_sort());
        assert_eq!(all.total_count, 3);
    }

    #[test]
    fn filters_by_recurring_status_and_frequency() {
        let app = mock_app();
        let active = run(
            &app,
            json!({ "recurringStatuses": ["active"] }),
            default_sort(),
        );
        assert_eq!(ids(&active), vec!["t3"]);

        let monthly = run(
            &app,
            json!({ "recurringFrequencies": ["monthly"] }),
            default_sort(),
        );
        assert_eq!(ids(&monthly), vec!["t3"]);

        let paused = run(
            &app,
            json!({ "recurringStatuses": ["paused"] }),
            default_sort(),
        );
        assert_eq!(paused.total_count, 0);
    }

    #[test]
    fn sorts_by_amount_both_directions() {
        let app = mock_app();
        let asc = run(
            &app,
            json!({}),
            json!({ "field": "amount", "direction": "asc" }),
        );
        assert_eq!(ids(&asc), vec!["t3", "t2", "t1"]);

        let desc = run(
            &app,
            json!({}),
            json!({ "field": "amount", "direction": "desc" }),
        );
        assert_eq!(ids(&desc), vec!["t1", "t2", "t3"]);
    }

    #[test]
    fn malicious_sort_direction_falls_back_to_asc() {
        let app = mock_app();
        // Anything that isn't "desc" (case-insensitive) must be treated as ASC,
        // never interpolated into the SQL string.
        let res = run(
            &app,
            json!({}),
            json!({ "field": "amount", "direction": "asc; DROP TABLE transactions; --" }),
        );
        assert_eq!(res.total_count, 3);
        assert_eq!(ids(&res), vec!["t3", "t2", "t1"]); // ASC by amount

        let upper = run(
            &app,
            json!({}),
            json!({ "field": "amount", "direction": "DeSc" }),
        );
        assert_eq!(ids(&upper), vec!["t1", "t2", "t3"]); // case-insensitive DESC
    }

    #[test]
    fn unknown_sort_field_falls_back_to_created_at() {
        let app = mock_app();
        let res = run(
            &app,
            json!({}),
            json!({ "field": "bogus", "direction": "asc" }),
        );
        assert_eq!(res.total_count, 3);
        assert_eq!(ids(&res), vec!["t1", "t2", "t3"]); // created_at order
    }

    #[test]
    fn paginates_with_correct_total_count() {
        let app = mock_app();
        let page1: PaginatedTransactionsResponse = get_filtered_transactions_handler(
            app.state::<crate::DbState>(),
            serde_json::from_value(json!({
                "filters": {},
                "pagination": { "page": 1, "limit": 2 },
                "sorting": { "field": "date", "direction": "asc" },
            }))
            .unwrap(),
        )
        .unwrap();
        assert_eq!(page1.total_count, 3);
        assert_eq!(ids(&page1), vec!["t1", "t2"]);

        let page2: PaginatedTransactionsResponse = get_filtered_transactions_handler(
            app.state::<crate::DbState>(),
            serde_json::from_value(json!({
                "filters": {},
                "pagination": { "page": 2, "limit": 2 },
                "sorting": { "field": "date", "direction": "asc" },
            }))
            .unwrap(),
        )
        .unwrap();
        assert_eq!(page2.total_count, 3);
        assert_eq!(ids(&page2), vec!["t3"]);
    }

    fn seed_tied_rows(app: &tauri::App<tauri::test::MockRuntime>) {
        let db_state = app.state::<crate::DbState>();
        let conn = db_state.0.lock().expect("db lock");
        conn.execute_batch(
            "INSERT INTO transactions
                (id, date, amount, currency, description, type, category, payment_method, created_at)
             VALUES
                ('a', '2024-01-01', 10.0, 'ILS', 'TIE', 'expense', 'food', 'cash', '2024-01-01T00:00:00Z'),
                ('b', '2024-01-01', 10.0, 'ILS', 'TIE', 'expense', 'food', 'cash', '2024-01-01T00:00:00Z'),
                ('c', '2024-03-01', 10.0, 'ILS', 'TIE', 'expense', 'food', 'cash', '2024-03-01T00:00:00Z'),
                ('d', '2024-02-01', 10.0, 'ILS', 'TIE', 'expense', 'food', 'cash', '2024-02-01T00:00:00Z'),
                ('n', '2024-01-15', 10.0, 'ILS', 'TIE', 'expense', NULL, 'cash', '2024-01-15T00:00:00Z'),
                ('z', '2024-01-01', 10.0, 'ILS', 'TIE', 'income', 'food', 'cash', '2024-01-01T00:00:00Z');",
        )
        .expect("tie seed");
    }

    fn page_tied(
        app: &tauri::App<tauri::test::MockRuntime>,
        page: usize,
        limit: usize,
        field: &str,
        direction: &str,
    ) -> PaginatedTransactionsResponse {
        get_filtered_transactions_handler(
            app.state::<crate::DbState>(),
            serde_json::from_value(json!({
                "filters": { "search": "TIE" },
                "pagination": { "page": page, "limit": limit },
                "sorting": { "field": field, "direction": direction },
            }))
            .unwrap(),
        )
        .unwrap()
    }

    #[test]
    fn tied_sort_keys_page_without_duplicates_or_gaps() {
        let app = mock_app();
        seed_tied_rows(&app);

        // Equal types break on created_at DESC, then id DESC. Direction of the
        // chosen column does not flip those tiebreakers.
        let page1 = page_tied(&app, 1, 2, "type", "asc");
        let page2 = page_tied(&app, 2, 2, "type", "asc");
        let page3 = page_tied(&app, 3, 2, "type", "asc");
        assert_eq!(page1.total_count, 6);
        assert_eq!(ids(&page1), vec!["c", "d"]);
        assert_eq!(ids(&page2), vec!["n", "b"]);
        assert_eq!(ids(&page3), vec!["a", "z"]);

        let seen = [ids(&page1), ids(&page2), ids(&page3)].concat();
        let mut unique = seen.clone();
        unique.sort();
        unique.dedup();
        assert_eq!(seen.len(), unique.len());
        assert_eq!(unique, vec!["a", "b", "c", "d", "n", "z"]);

        let desc = page_tied(&app, 1, 10, "type", "desc");
        assert_eq!(ids(&desc), vec!["z", "c", "d", "n", "b", "a"]);

        // Equal amounts keep created_at DESC, id DESC in both directions.
        let amount_asc = page_tied(&app, 1, 10, "amount", "asc");
        assert_eq!(ids(&amount_asc), vec!["c", "d", "n", "z", "b", "a"]);
        let amount_desc = page_tied(&app, 1, 10, "amount", "desc");
        assert_eq!(ids(&amount_desc), vec!["c", "d", "n", "z", "b", "a"]);

        // Same calendar date breaks on id DESC, not on the date direction.
        let date_asc = page_tied(&app, 1, 10, "date", "asc");
        assert_eq!(ids(&date_asc), vec!["z", "b", "a", "n", "d", "c"]);
        let date_desc = page_tied(&app, 1, 10, "date", "desc");
        assert_eq!(ids(&date_desc), vec!["c", "d", "n", "z", "b", "a"]);

        // SQLite still sorts NULL categories first on ASC and last on DESC.
        let category_asc = page_tied(&app, 1, 10, "category", "asc");
        assert_eq!(ids(&category_asc), vec!["n", "c", "d", "z", "b", "a"]);
        let category_desc = page_tied(&app, 1, 10, "category", "desc");
        assert_eq!(ids(&category_desc), vec!["c", "d", "z", "b", "a", "n"]);
    }

    fn seed_same_instant(app: &tauri::App<tauri::test::MockRuntime>, count: i32) {
        let db_state = app.state::<crate::DbState>();
        let conn = db_state.0.lock().expect("db lock");
        for n in 1..=count {
            conn.execute(
                "INSERT INTO transactions
                    (id, date, amount, currency, description, type, category, payment_method, created_at)
                 VALUES (?1, '2024-06-01', 10.0, 'ILS', 'PAGE', 'expense', 'food', 'cash', '2024-06-01T00:00:00Z')",
                params![format!("p-{n:02}")],
            )
            .expect("page seed");
        }
    }

    #[test]
    fn tied_date_pages_across_twenty_rows_have_no_gaps() {
        let app = mock_app();
        seed_same_instant(&app, 25);
        let expected: Vec<String> = (1..=25).rev().map(|n| format!("p-{n:02}")).collect();

        for (field, direction) in [
            ("date", "asc"),
            ("date", "desc"),
            ("type", "asc"),
            ("amount", "desc"),
        ] {
            let page1 = page_tied_search(&app, "PAGE", 1, 20, field, direction);
            let page2 = page_tied_search(&app, "PAGE", 2, 20, field, direction);
            assert_eq!(page1.total_count, 25, "{field} {direction}");
            assert_eq!(
                ids(&page1),
                expected[..20].to_vec(),
                "{field} {direction} page 1"
            );
            assert_eq!(
                ids(&page2),
                expected[20..].to_vec(),
                "{field} {direction} page 2"
            );
            let seen = [ids(&page1), ids(&page2)].concat();
            let mut unique = seen.clone();
            unique.sort();
            unique.dedup();
            assert_eq!(seen.len(), 25);
            assert_eq!(unique.len(), 25);
            assert_eq!(unique.len(), seen.len());
        }
    }

    #[test]
    fn null_created_at_stays_last_on_desc_tiebreaker() {
        let app = mock_app();
        seed_same_instant(&app, 1);
        let db_state = app.state::<crate::DbState>();
        {
            let conn = db_state.0.lock().expect("db lock");
            conn.execute(
                "INSERT INTO transactions
                    (id, date, amount, currency, description, type, category, payment_method, created_at)
                 VALUES ('p-null', '2024-06-01', 10.0, 'ILS', 'PAGE', 'expense', 'food', 'cash', NULL)",
                [],
            )
            .expect("null created_at");
        }
        // SQLite DESC puts NULLs last. No NULLS LAST clause is added.
        let desc = page_tied_search(&app, "PAGE", 1, 10, "date", "desc");
        assert_eq!(ids(&desc), vec!["p-01", "p-null"]);
        let asc = page_tied_search(&app, "PAGE", 1, 10, "date", "asc");
        assert_eq!(ids(&asc), vec!["p-01", "p-null"]);
    }

    fn page_tied_search(
        app: &tauri::App<tauri::test::MockRuntime>,
        search: &str,
        page: usize,
        limit: usize,
        field: &str,
        direction: &str,
    ) -> PaginatedTransactionsResponse {
        get_filtered_transactions_handler(
            app.state::<crate::DbState>(),
            serde_json::from_value(json!({
                "filters": { "search": search },
                "pagination": { "page": page, "limit": limit },
                "sorting": { "field": field, "direction": direction },
            }))
            .unwrap(),
        )
        .unwrap()
    }

    fn transaction_count(app: &tauri::App<tauri::test::MockRuntime>) -> i64 {
        let db_state = app.state::<crate::DbState>();
        let conn = db_state.0.lock().expect("db lock");
        conn.query_row("SELECT COUNT(*) FROM transactions", [], |row| row.get(0))
            .expect("count")
    }

    fn transaction_field(
        app: &tauri::App<tauri::test::MockRuntime>,
        id: &str,
        field: &str,
    ) -> Option<String> {
        let column = match field {
            "category" => "category",
            "payment_method" => "payment_method",
            "description" => "description",
            "recipient" => "recipient",
            "type" => "type",
            _ => panic!("unsupported test field"),
        };
        let db_state = app.state::<crate::DbState>();
        let conn = db_state.0.lock().expect("db lock");
        conn.query_row(
            &format!("SELECT {} FROM transactions WHERE id = ?1", column),
            params![id],
            |row| row.get(0),
        )
        .expect("field")
    }

    fn insert_initial_balance_transaction(app: &tauri::App<tauri::test::MockRuntime>) {
        let db_state = app.state::<crate::DbState>();
        let conn = db_state.0.lock().expect("db lock");
        conn.execute(
            "INSERT INTO transactions
                (id, date, amount, currency, type, category, payment_method, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                "t_initial",
                "2024-01-01",
                0.0,
                "ILS",
                "initial_balance",
                "opening",
                "system",
                "2024-01-01T00:00:00Z"
            ],
        )
        .expect("insert initial_balance transaction");
    }

    #[test]
    fn bulk_delete_transactions_deletes_all_requested_ids() {
        let app = mock_app();
        let deleted = bulk_delete_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t1".to_string(), "t2".to_string()],
        )
        .expect("bulk delete");

        assert_eq!(deleted, 2);
        assert_eq!(transaction_count(&app), 1);
    }

    #[test]
    fn bulk_delete_transactions_rolls_back_when_any_id_is_missing() {
        let app = mock_app();
        let err = bulk_delete_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t1".to_string(), "missing".to_string()],
        )
        .expect_err("missing id should fail");

        assert!(err.contains("not found"), "unexpected error: {err}");
        assert_eq!(transaction_count(&app), 3);
    }

    #[test]
    fn bulk_update_transactions_updates_payment_method_for_all_requested_ids() {
        let app = mock_app();
        let updated = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t1".to_string(), "t2".to_string()],
            json!({ "payment_method": "bank" }),
        )
        .expect("bulk update");

        assert_eq!(updated, 2);
        assert_eq!(
            transaction_field(&app, "t1", "payment_method"),
            Some("bank".to_string())
        );
        assert_eq!(
            transaction_field(&app, "t2", "payment_method"),
            Some("bank".to_string())
        );
    }

    #[test]
    fn bulk_update_transactions_rejects_duplicate_and_empty_ids() {
        let app = mock_app();

        let duplicate = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t1".to_string(), "t1".to_string()],
            json!({ "payment_method": "bank" }),
        )
        .expect_err("duplicate ids should fail");
        assert!(
            duplicate.contains("duplicate"),
            "unexpected error: {duplicate}"
        );

        let empty = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t1".to_string(), " ".to_string()],
            json!({ "payment_method": "bank" }),
        )
        .expect_err("empty ids should fail");
        assert!(empty.contains("empty"), "unexpected error: {empty}");
    }

    #[test]
    fn bulk_update_transactions_rejects_initial_balance_row_type_for_allowed_fields() {
        let app = mock_app();
        insert_initial_balance_transaction(&app);

        let payment_method_err = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t_initial".to_string()],
            json!({ "payment_method": "bank" }),
        )
        .expect_err("initial_balance row type should block payment_method update");
        assert!(
            payment_method_err.contains("initial_balance"),
            "unexpected error: {payment_method_err}"
        );
        assert_eq!(
            transaction_field(&app, "t_initial", "payment_method"),
            Some("system".to_string())
        );

        let category_err = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t_initial".to_string()],
            json!({ "category": "changed" }),
        )
        .expect_err("initial_balance row type should block category update");
        assert!(
            category_err.contains("initial_balance"),
            "unexpected error: {category_err}"
        );
        assert_eq!(
            transaction_field(&app, "t_initial", "category"),
            Some("opening".to_string())
        );
    }

    #[test]
    fn bulk_update_transactions_rejects_mixed_category_families() {
        let app = mock_app();
        let err = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t1".to_string(), "t2".to_string()],
            json!({ "category": "shared" }),
        )
        .expect_err("mixed income/expense category update should fail");

        assert!(err.contains("category family"), "unexpected error: {err}");
        assert_eq!(
            transaction_field(&app, "t1", "category"),
            Some("salary".to_string())
        );
        assert_eq!(
            transaction_field(&app, "t2", "category"),
            Some("food".to_string())
        );
    }

    #[test]
    fn bulk_update_transactions_rejects_income_and_donation_category_with_rollback() {
        let app = mock_app();
        let err = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t1".to_string(), "t3".to_string()],
            json!({ "category": "shared" }),
        )
        .expect_err("donation is not an applicable category family");

        assert!(err.contains("category family"), "unexpected error: {err}");
        assert_eq!(
            transaction_field(&app, "t1", "category"),
            Some("salary".to_string())
        );
        assert_eq!(transaction_field(&app, "t3", "category"), None);
    }

    #[test]
    fn bulk_update_transactions_rejects_oversized_text_values() {
        let app = mock_app();
        let oversized = "a".repeat(51);
        let err = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t1".to_string()],
            json!({ "category": oversized }),
        )
        .expect_err("oversized category should fail");

        assert!(
            err.contains("50 character limit"),
            "unexpected error: {err}"
        );
        assert_eq!(
            transaction_field(&app, "t1", "category"),
            Some("salary".to_string())
        );
    }

    #[test]
    fn bulk_update_transactions_writes_payment_method_and_description_together() {
        let app = mock_app();
        let updated = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t1".to_string(), "t2".to_string()],
            json!({
                "payment_method": "bank",
                "description": "Pizza"
            }),
        )
        .expect("bulk update");

        assert_eq!(updated, 2);
        assert_eq!(
            transaction_field(&app, "t1", "payment_method"),
            Some("bank".to_string())
        );
        assert_eq!(
            transaction_field(&app, "t2", "payment_method"),
            Some("bank".to_string())
        );
        assert_eq!(
            transaction_field(&app, "t1", "description"),
            Some("Pizza".to_string())
        );
        assert_eq!(
            transaction_field(&app, "t2", "description"),
            Some("Pizza".to_string())
        );
        assert_eq!(
            transaction_field(&app, "t1", "category"),
            Some("salary".to_string())
        );
        assert_eq!(
            transaction_field(&app, "t2", "category"),
            Some("food".to_string())
        );
    }

    #[test]
    fn bulk_update_transactions_rejects_oversized_description_with_rollback() {
        let app = mock_app();
        let err = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t1".to_string()],
            json!({ "description": "a".repeat(101) }),
        )
        .expect_err("oversized description should fail");

        assert!(
            err.contains("100 character limit"),
            "unexpected error: {err}"
        );
        assert_eq!(
            transaction_field(&app, "t1", "description"),
            Some("משכורת ינואר".to_string())
        );
    }

    #[test]
    fn bulk_update_transactions_rejects_plain_expense_chomesh() {
        let app = mock_app();
        let err = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t2".to_string()],
            json!({ "is_chomesh": true }),
        )
        .expect_err("plain expense should reject chomesh");

        assert!(err.contains("same allowed type"), "unexpected error: {err}");
        assert_eq!(
            transaction_field(&app, "t2", "type"),
            Some("expense".to_string())
        );
    }

    #[test]
    fn bulk_update_transactions_rejects_mixed_types_for_chomesh() {
        let app = mock_app();
        let err = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t1".to_string(), "t2".to_string()],
            json!({ "is_chomesh": true }),
        )
        .expect_err("mixed types should reject chomesh");

        assert!(err.contains("same allowed type"), "unexpected error: {err}");
    }

    #[test]
    fn bulk_update_transactions_rejects_recipient_for_donation_and_expense() {
        let app = mock_app();
        let err = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t2".to_string(), "t3".to_string()],
            json!({ "recipient": "charity" }),
        )
        .expect_err("donation plus expense should reject recipient");

        assert!(err.contains("donations"), "unexpected error: {err}");
        assert_eq!(transaction_field(&app, "t2", "recipient"), None);
        assert_eq!(
            transaction_field(&app, "t3", "recipient"),
            Some("ישיבה".to_string())
        );
    }

    #[test]
    fn bulk_update_transactions_rejects_unknown_json_key() {
        let app = mock_app();
        let err = bulk_update_transactions_handler(
            app.state::<crate::DbState>(),
            vec!["t1".to_string()],
            json!({ "amount": 12 }),
        )
        .expect_err("unknown key should fail");

        assert!(
            err.contains("Unsupported bulk update field"),
            "unexpected error: {err}"
        );
        assert_eq!(
            transaction_field(&app, "t1", "category"),
            Some("salary".to_string())
        );
    }
}
