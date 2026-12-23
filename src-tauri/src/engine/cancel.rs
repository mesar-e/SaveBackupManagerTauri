use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

#[derive(Default)]
pub struct OperationRegistry {
    flags: Mutex<HashMap<String, Arc<AtomicBool>>>,
}

impl OperationRegistry {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn register(&self, operation_id: &str) -> Arc<AtomicBool> {
        let flag = Arc::new(AtomicBool::new(false));
        if let Ok(mut map) = self.flags.lock() {
            map.insert(operation_id.to_string(), Arc::clone(&flag));
        }
        flag
    }

    pub fn cancel(&self, operation_id: &str) -> bool {
        if let Ok(map) = self.flags.lock() {
            if let Some(flag) = map.get(operation_id) {
                flag.store(true, Ordering::Relaxed);
                return true;
            }
        }
        false
    }

    pub fn remove(&self, operation_id: &str) {
        if let Ok(mut map) = self.flags.lock() {
            map.remove(operation_id);
        }
    }
}

pub struct OperationGuard<'a> {
    registry: &'a OperationRegistry,
    operation_id: String,
    pub flag: Arc<AtomicBool>,
}

impl<'a> OperationGuard<'a> {
    pub fn register(registry: &'a OperationRegistry, operation_id: impl Into<String>) -> Self {
        let id = operation_id.into();
        let flag = registry.register(&id);
        Self {
            registry,
            operation_id: id,
            flag,
        }
    }
}

impl Drop for OperationGuard<'_> {
    fn drop(&mut self) {
        self.registry.remove(&self.operation_id);
    }
}
