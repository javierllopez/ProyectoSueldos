# Página de Inicio Pública (`index.html`)

**Ruta:** `/` (`public/index.html`) · **Acceso:** Público (sin autenticación previa)

Esta pantalla presenta las capacidades de **ProyectoSueldos** para estudios contables y áreas de Recursos Humanos en Argentina, con acceso directo al inicio de sesión, al registro de prueba gratuita de 14 días y a este Manual de Usuario.

![Vista de Página de Inicio Pública](/img/screens/landing.png)

## Barra de Navegación Superior y Acciones Principales

| Control / Botón | Ubicación | Función exacta |
| :--- | :--- | :--- |
| Logo **PS ProyectoSueldos** | Izquierda de barra | Recarga la página principal (`/`). |
| Enlaces de sección (`Vistas Reales`, `Características`, `Arquitectura Multi-Tenant`, `Auditoría Fórmulas`, `Planes`, `Preguntas Frecuentes`) | Barra central | Desplaza suavemente el scroll hacia la sección informativa correspondiente. En móviles se abre con el ícono de menú hamburguesa. |
| Enlace **Manual de Usuario** | Barra central / Pie de página | Abre `/manual/` en una nueva pestaña del navegador (`target="_blank"`). |
| ![Botón Iniciar Sesión](/img/buttons/btn-landing-login.png) **Iniciar Sesión** | Barra derecha | Redirige a [`/login.html`](/01-primeros-pasos/ingreso) para ingresar con usuario y contraseña. |
| ![Botón Comenzar Gratis](/img/buttons/btn-landing-start.png) **Comenzar Gratis** | Barra derecha y tarjetas de planes | Redirige a [`/register.html`](/01-primeros-pasos/registro) para crear una cuenta nueva con 14 días de evaluación. |
| ![Botón Explorar Sistema en Vivo](/img/buttons/btn-landing-explore.png) **Explorar Sistema en Vivo** | Sección Hero | Desplaza hacia la galería interactiva de **Vistas Reales** (`#vistas-reales`). |

## Galería Interactiva de Vistas Reales y Secciones Informativas

- **Pestañas de Showcase (`1. Liquidación y Nómina Mensual`, `2. Recibo Oficial de Haberes`, `3. Censo de Personal & Legajos`, `4. Panel General & Empresas`):** Alternan las vistas reales de muestra; al hacer clic en cualquier imagen se abre un visor ampliado (*Lightbox*) cerrable con el botón `×` o la tecla <kbd>Esc</kbd>.
- **Bloques informativos:** Detallan la arquitectura multi-tenant con base MySQL dedicada por empresa, el simulador/auditoría de fórmulas y la tabla comparativa de planes.
