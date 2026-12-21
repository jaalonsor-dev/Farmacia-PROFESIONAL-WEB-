# 🏥 Farmacia-PROFESIONAL-WEB-

Software funcional de gestión farmacéutica diseñado con una interfaz limpia, moderna y enfocada en el sector salud (paleta blanca y azul)[cite: 1].

## 🛠️ Arquitectura y Tecnologías
- **Frontend:** HTML5, CSS3 y JavaScript (diseño limpio orientado al sector farmacéutico, con soporte para personalización de temas y modo oscuro).
- **Backend:** Node.js (API REST modular).
- **Base de Datos:** SQL (SQLite).

## 📂 Estructura del Proyecto
```text

Proyecto_Farmacia/
├── .gitignore               # Ignora node_modules, .env y archivos *.db
├── backend/
│   ├── .env                 # Variables de entorno
│   ├── config/
│   │   ├── database.js      # Conexión a BD (SQLite)
│   │   ├── initDb.js        # Script de inicialización
│   │   └── mailer.js        # Configuración de correo
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── cajaController.js
│   │   └── inventarioController.js
│   ├── middlewares/         # Autenticación y validaciones
│   │   └── authMiddleware.js
│   ├── models/              # Consultas a BD / Esquemas
│   │   ├── userModel.js
│   │   ├── cajaModel.js
│   │   └── inventarioModel.js
│   ├── routes/
│   │   ├── auth.routes.js
│   │   ├── caja.routes.js
│   │   └── inventario.routes.js
│   ├── data/                # Almacenamiento de farmacia.db
│   │   └── farmacia.db
│   ├── package.json
│   └── server.js
└── frontend/
    ├── css/
    │   └── styles.css
    ├── js/
    │   ├── app.js
    │   └── auth.js
    └── index.html

```

    ⚙️ Módulos Actuales
Validación de usuario: Autenticación y control de acceso.

Gestión de inventario: Administración de productos y stock.

Movimientos de caja: Registro de entradas, salidas y control diario.

Reportes de venta: Desglose de ventas por usuario.

Estadísticas mensuales: Seguimiento del rendimiento del mes en curso.

🚀 Cómo ejecutar el proyecto localmente
Entra a la carpeta del backend e inicia el servidor:

Bash
cd backend
node server.js
Si el puerto 3000 se encuentra ocupado en Windows, puedes liberarlo desde PowerShell con:

PowerShell
Stop-Process -Id (Get-NetTCPConnection -LocalPort 3000).OwningProcess -Force
🗺️ Hoja de Ruta y Próximas Mejoras
Orden de implementación recomendado
Seguridad: Contraseñas cifradas y login real en el servidor.

-Estructura: Separación clara del backend (rutas, servicios, controladores y validaciones) para escalar sin enredos.

-Funciones: Devoluciones, alertas de vencimiento, historial de movimientos y permisos por rol.

-Escalabilidad: Migración de SQLite a un motor de base de datos más robusto según la demanda.

-Nuevas funcionalidades planificadas
-Punto de Venta (POS):

-Lector de códigos de barras integrado.

-Cálculo automático de cambio al pagar en efectivo.

-Mejor gestión de los productos del inventario directamente desde el punto de venta.

-Reportes y Excel:

Exportación a Excel por rango de fechas personalizado o accesos rápidos (día, semana, mes, año).

Mejora visual del frontend en el selector de fechas para exportar Excel.

Archivo automático de estadísticas de venta mensuales en SQL con buscador para exportar a Excel cuando se consulte.

-Base de Datos y Tiquets:

Ciclo automático configurable para el reinicio de la base de datos diaria y botón de borrado manual (restringido por permisos de usuario).

Ocultamiento automático del historial de tiquets después de un periodo configurable (día, semana, mes o año).

-Personalización y Despliegue:

Configuración de usuario, colores de interfaz y modo oscuro.

Ejecución automática del servidor local e instalador para facilitar el uso en farmacias.
