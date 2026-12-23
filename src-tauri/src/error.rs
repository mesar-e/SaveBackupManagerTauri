use serde::Serialize;
use thiserror::Error;

use crate::models::LockReport;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("{0}")]
    NotImplemented(String),

    #[error("{0}")]
    NotFound(String),

    #[error("{0}")]
    InvalidInput(String),

    #[error("{message}")]
    Locked {
        message: String,
        report: LockReport,
    },

    #[error("{0}")]
    DuplicateBackup(String),

    #[error("{0}")]
    NoSaveFiles(String),

    #[error("{0}")]
    Cancelled(String),

    #[error("{0}")]
    Security(String),

    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),

    #[error("Serialization error: {0}")]
    Serde(#[from] serde_json::Error),

    #[error("{0}")]
    Other(String),
}

impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::NotImplemented(_) => "NotImplemented",
            Self::NotFound(_) => "NotFound",
            Self::InvalidInput(_) => "InvalidInput",
            Self::Locked { .. } => "Locked",
            Self::DuplicateBackup(_) => "DuplicateBackup",
            Self::NoSaveFiles(_) => "NoSaveFiles",
            Self::Cancelled(_) => "Cancelled",
            Self::Security(_) => "Security",
            Self::Io(_) => "Io",
            Self::Serde(_) => "Serialization",
            Self::Other(_) => "Internal",
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct SerializedAppError<'a> {
    code: &'static str,
    message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    lock_report: Option<&'a LockReport>,
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        let lock_report = match self {
            Self::Locked { report, .. } => Some(report),
            _ => None,
        };
        let payload = SerializedAppError {
            code: self.code(),
            message: self.to_string(),
            lock_report,
        };
        payload.serialize(serializer)
    }
}

pub type AppResult<T> = Result<T, AppError>;
