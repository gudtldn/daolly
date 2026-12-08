//! 전체 데이터 삭제
//!
//! 거의 쓰지 않지만 되돌리기 어려운 작업이라, 화면에서 확인 문구(`전체 삭제`)를 그대로
//! 입력해야만 실행합니다. 화면을 거치지 않은 호출도 막도록 문구 확인은 서버에서도 합니다.
//! (예전 프로그램 데이터 가져오기는 개발자 도구로 옮겼습니다: `crate::legacy_import`)

use sea_orm::{
    ConnectionTrait, DatabaseConnection, DbBackend, DbErr, EntityTrait, Statement, TransactionTrait,
};
use serde::Serialize;

use crate::db::entities::{category, customer, payment, price_item, work_item, work_item_detail};
use crate::error::AppError;

/// 전체 삭제 확인 문구
pub const CLEAR_ALL_CONFIRM: &str = "전체 삭제";

/// 확인 문구가 맞는지 확인합니다. (앞뒤 공백은 무시)
pub fn check_clear_confirm(confirm: &str) -> Result<(), AppError> {
    if confirm.trim() == CLEAR_ALL_CONFIRM {
        Ok(())
    } else {
        Err(AppError::Validation(format!(
            "확인 문구가 맞지 않아 지우지 않았습니다. '{CLEAR_ALL_CONFIRM}'를 그대로 입력해 주세요."
        )))
    }
}

/// 지금 화면에 보이는 데이터 수 (삭제 확인 창에 보여 주기 위함)
#[derive(Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DataCounts {
    pub customers: i64,
    pub work_items: i64,
    pub payments: i64,
    pub price_items: i64,
}

pub async fn data_counts<C: ConnectionTrait>(db: &C) -> Result<DataCounts, DbErr> {
    let row = db
        .query_one(Statement::from_string(
            DbBackend::Sqlite,
            "SELECT
                (SELECT COUNT(*) FROM customers WHERE deleted_at IS NULL),
                (SELECT COUNT(*) FROM work_items WHERE deleted_at IS NULL),
                (SELECT COUNT(*) FROM payments WHERE voided_at IS NULL),
                (SELECT COUNT(*) FROM price_items)",
        ))
        .await?
        .ok_or_else(|| DbErr::Custom("데이터 수를 읽지 못했습니다".into()))?;
    Ok(DataCounts {
        customers: row.try_get_by_index(0)?,
        work_items: row.try_get_by_index(1)?,
        payments: row.try_get_by_index(2)?,
        price_items: row.try_get_by_index(3)?,
    })
}

/// 모든 데이터를 삭제합니다.
pub async fn clear_database(db: &DatabaseConnection) -> Result<(), DbErr> {
    db.transaction::<_, (), DbErr>(|txn| {
        Box::pin(async move {
            // 하위 테이블부터 삭제 (외래 키 제약 조건 고려)
            txn.execute_unprepared("DELETE FROM audit_log").await?;
            work_item_detail::Entity::delete_many().exec(txn).await?;
            payment::Entity::delete_many().exec(txn).await?;
            work_item::Entity::delete_many().exec(txn).await?;
            customer::Entity::delete_many().exec(txn).await?;
            price_item::Entity::delete_many().exec(txn).await?;
            category::Entity::delete_many().exec(txn).await?;
            Ok(())
        })
    })
    .await
    .map_err(|e| match e {
        sea_orm::TransactionError::Connection(e) => e,
        sea_orm::TransactionError::Transaction(e) => e,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::error::ErrorCode;
    use crate::test_helpers::setup_test_db;

    #[test]
    fn clear_requires_exact_phrase() {
        assert!(check_clear_confirm("전체 삭제").is_ok());
        assert!(check_clear_confirm("  전체 삭제 ").is_ok());
        for wrong in ["", "삭제", "전체삭제", "전체 삭제해"] {
            assert_eq!(
                check_clear_confirm(wrong).unwrap_err().code(),
                ErrorCode::Validation,
                "{wrong}"
            );
        }
    }

    /// 삭제(보관)·취소한 기록은 세지 않음
    #[tokio::test]
    async fn counts_visible_data() {
        let db = setup_test_db().await.unwrap();
        let c = crate::services::customers::create(&db, "고객".into(), None, None)
            .await
            .unwrap();
        let gone = crate::services::customers::create(&db, "지운 고객".into(), None, None)
            .await
            .unwrap();
        crate::services::customers::delete(&db, gone.id)
            .await
            .unwrap();
        let wi = crate::services::work_items::create(
            &db,
            c.id,
            Some("접수".into()),
            1000,
            None,
            None,
            vec![],
        )
        .await
        .unwrap();
        let p = crate::services::payments::create(&db, wi.id, 500, Some("cash".into()), None)
            .await
            .unwrap();
        crate::services::payments::create(&db, wi.id, 500, Some("card".into()), None)
            .await
            .unwrap();
        crate::services::payments::delete(&db, p.id).await.unwrap();

        assert_eq!(
            data_counts(&db).await.unwrap(),
            DataCounts {
                customers: 1,
                work_items: 1,
                payments: 1,
                price_items: 0,
            }
        );
    }

    /// '모든 데이터 삭제'는 외래 키가 RESTRICT여도 하위 테이블부터 지워 모두 비움
    #[tokio::test]
    async fn clear_database_removes_everything() {
        let db = setup_test_db().await.unwrap();
        let c = crate::services::customers::create(&db, "고객".into(), None, None)
            .await
            .unwrap();
        let wi = crate::services::work_items::create(
            &db,
            c.id,
            Some("접수".into()),
            1000,
            None,
            None,
            vec![],
        )
        .await
        .unwrap();
        crate::services::payments::create(&db, wi.id, 1000, Some("cash".into()), None)
            .await
            .unwrap();
        crate::services::orders::cancel(&db, wi.id).await.unwrap();

        clear_database(&db).await.unwrap();

        for table in ["customers", "work_items", "payments", "audit_log"] {
            let count: i64 = db
                .query_one(sea_orm::Statement::from_string(
                    sea_orm::DbBackend::Sqlite,
                    format!("SELECT COUNT(*) FROM {table}"),
                ))
                .await
                .unwrap()
                .unwrap()
                .try_get_by_index(0)
                .unwrap();
            assert_eq!(count, 0, "{table}");
        }
    }
}
