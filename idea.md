# TECHNICAL SPECIFICATION (TECHNICAL REQUIREMENTS DOCUMENT)

## Project: Custom Sensory Product Store — Telegram Bot & Mini App

**Version:** 1.0  
**Project type:** Telegram-based e-commerce platform with a customizable product builder  
**Initial market:** Ukraine  
**Primary language:** Ukrainian  
**Currency:** UAH (₴)  
**Target audience:** Parents and adults purchasing personalized sensory products for children aged 4–8  
**Platform:** Telegram Bot, with an optional Telegram Mini App interface  
**Project stage:** MVP (Minimum Viable Product)

---

# 1. PROJECT OVERVIEW

## 1.1. Project Concept

The goal is to develop a Telegram-based online store where customers can create personalized sensory products that resemble desserts, such as:

- Slime pizza
- Slime donuts
- Slime ice cream
- Slime cupcakes
- Slime cakes

Customers should be able to customize their products by selecting different parameters, including:

- Product type
- Budget
- Base texture
- Color
- Scent
- Decorative elements
- Fillings and additional components
- Packaging
- Personalized product name or label

The platform should function as an interactive product configurator rather than a traditional online store.

The customer makes choices step by step, sees the current product price, reviews the final configuration, provides delivery information, and completes payment.

After successful payment, the system automatically sends the order details to the administrator.

The administrator manually manufactures and ships the customized product.

## 1.2. Main Business Objective

The primary objective is to create a simple, convenient, and engaging purchasing experience that allows customers to design unique products without communicating with the seller manually.

The system should:

1. Make product customization easy and enjoyable.
2. Allow customers to control their budget.
3. Automatically calculate the final price.
4. Accept and verify online payments.
5. Send complete order information to the administrator.
6. Allow the administrator to manage orders.
7. Reduce manual communication and order-processing time.
8. Support future expansion, including TikTok marketing and live product creation.

## 1.3. Key Product Principle

Every order should be individually configured by the customer.

The administrator must receive a clear production specification containing all selected product parameters.

The platform must not generate paid orders without a valid product configuration and confirmed payment.

---

# 2. PLATFORM ARCHITECTURE

The solution should consist of two main components.

## 2.1. Telegram Bot

The Telegram Bot will handle:

- Starting the customer journey
- Displaying the product catalog
- Guiding customers through customization
- Asking configuration questions
- Saving unfinished configurations
- Displaying the final order summary
- Collecting customer and delivery information
- Providing payment links
- Sending order confirmations
- Providing order status updates

## 2.2. Telegram Mini App (Optional Visual Interface)

A Telegram Mini App may be used to provide a more visual customization experience.

It should allow customers to see an approximate preview of their product while selecting components.

For example:

- Selecting a pink base changes the product preview.
- Selecting a donut changes the product shape.
- Selecting sprinkles adds decorative elements.
- Selecting packaging updates the final presentation.

The visual preview is illustrative and does not need to represent the exact physical product.

**MVP recommendation:** The developer should first implement the complete customization and ordering logic through the Telegram Bot. The Mini App visual configurator should be implemented as a separate, clearly estimated development phase if it significantly increases the project budget.

The architecture should allow the Mini App to be added later without rebuilding the ordering and payment system.

## 2.3. Backend

The backend should manage:

- Product catalog
- Customization options
- Pricing rules
- Customer profiles
- Saved configurations
- Orders
- Payment status
- Order status
- Administrator notifications
- Basic analytics

A database must be used to store all relevant information.

The backend should be independent of the Telegram interface so that additional sales channels can be integrated in the future.

---

# 3. USER ROLES

The system must support two main user roles.

## 3.1. Customer

A customer should be able to:

- Start using the bot.
- Browse available products.
- Select a budget.
- Customize a product.
- Skip optional customization steps.
- Return to previous steps.
- Change selected options.
- Save an unfinished configuration.
- View the current price.
- Review the final product configuration.
- Submit an order.
- Pay online.
- Receive an order confirmation.
- Check the current order status.

## 3.2. Administrator

The administrator should be able to:

- Receive new paid orders.
- View complete product specifications.
- View customer and delivery information.
- Update order statuses.
- Manage products and customization options.
- Change prices.
- Enable or disable specific options.
- View order history.
- Receive notifications about new orders and payment events.

For the MVP, administration may be implemented through a separate Telegram Admin Bot or a simple web-based admin panel.

A web-based admin panel is preferred if it does not significantly increase the development budget.

---

# 4. CUSTOMER USER JOURNEY

The customer journey should be simple, intuitive, and visually appealing.

## STEP 1. START SCREEN

When a customer opens the bot, they should see a welcome message.

Example:

"Welcome to SLIME FACTORY!

Create your own unique sensory dessert!

Choose your favorite shape, color, texture, scent, and decorations. We will make your custom creation just for you."

Main buttons:

- Create My Product
- How It Works
- Product Gallery
- My Orders
- Contact Support

The welcome screen should include attractive product images.

## STEP 2. BUDGET SELECTION

Before starting customization, the customer selects their maximum budget.

Example budget options:

- Up to 249 UAH
- Up to 299 UAH
- Up to 349 UAH
- Up to 449 UAH

These values must be editable by the administrator.

The selected budget acts as a price limit.

The system should filter available products and customization options based on the selected budget.

**Important:** The customer must always see the current total price. The final price must never exceed the selected budget without the customer's explicit approval.

If an option is too expensive for the selected budget, it should either:

- Be hidden;
- Be marked as unavailable;
- Or be displayed with a clear explanation that selecting it requires a higher budget.

## STEP 3. PRODUCT TYPE SELECTION

The customer chooses the product they want to create.

Initial product categories:

1. Pizza
2. Donut
3. Ice Cream
4. Cupcake
5. Cake

Each product should have:

- Product name
- Product image
- Short description
- Starting price
- Available customization options

The administrator must be able to add new product types in the future without requiring major code changes.

## STEP 4. BASE TEXTURE SELECTION

The customer selects the base texture.

Example options:

- Glossy
- Matte
- Clear
- Fluffy
- Jelly-like

Each option should have an image or visual example.

The administrator must be able to enable or disable textures for individual product types.

## STEP 5. COLOR SELECTION

The customer selects the product color.

Example options:

- Pink
- Blue
- Purple
- Yellow
- Green
- White
- Red
- Custom color (optional)

The interface should display colors as visual swatches rather than text-only buttons.

The administrator must be able to manage available colors.

## STEP 6. SCENT SELECTION

The customer selects the product scent.

Example options:

- Strawberry
- Vanilla
- Bubblegum
- Watermelon
- Blueberry
- Coconut
- No scent

Each scent should have a short description and, optionally, an illustrative icon or image.

The system must allow the administrator to manage available scents.

Any scent options must be configured according to the product's intended age group and applicable safety requirements.

## STEP 7. DECORATIONS AND FILLINGS

The customer selects decorative elements.

Example options:

- Colorful sprinkles
- Mini decorative shapes
- Stars
- Hearts
- Glitter effect
- Decorative beads
- Other approved decorations

The system should support:

- Single-choice options
- Multiple-choice options
- Optional additional components
- Additional prices for selected components

Each option should display its additional cost, if applicable.

The customer should be able to skip this step.

The administrator must be able to configure which decorations are available for each product type.

## STEP 8. PACKAGING

The customer selects packaging.

Example options:

- Standard packaging — included
- Gift packaging — additional cost
- Personalized label — additional cost

The customer should be able to enter a short personalized product name or message, subject to a configurable character limit.

## STEP 9. FINAL PRODUCT SUMMARY

Before proceeding to checkout, the customer must see a complete summary.

Example:

**Your Custom Product**

Product: Slime Donut  
Budget: Up to 349 UAH  
Texture: Glossy  
Color: Pink  
Scent: Strawberry  
Decorations: Sprinkles and hearts  
Packaging: Gift packaging  
Personalized name: Sweet Dream

**Total: 329 UAH**

Buttons:

- Confirm and Continue
- Edit Product
- Start Over

The customer must be able to return to any previous customization step and change their selections.

The system must recalculate the price automatically after every change.

## STEP 10. CUSTOMER INFORMATION

After confirming the product configuration, the customer provides the required information.

Required fields:

- Customer's first and last name
- Phone number
- Delivery method
- Delivery address or parcel locker details
- Optional delivery instructions

The customer should be able to use their Telegram account information where available, but must confirm the information before submitting the order.

**Important:** The platform is intended for products for children, but the purchaser and account holder should be an adult. Customer contact and delivery information should be collected from the adult placing the order.

## STEP 11. PAYMENT

After submitting customer information, the system generates a payment link.

The payment provider should be selected according to the business owner's requirements and availability in Ukraine.

Potential providers include:

- LiqPay
- WayForPay
- Monobank acquiring

The final provider must be selected before development is completed.

Payment requirements:

1. Generate a unique payment session for each order.
2. Display the payment amount in UAH.
3. Redirect the customer to the payment provider.
4. Receive payment confirmation through a secure server-to-server webhook.
5. Update the order payment status automatically.
6. Notify the administrator after successful payment.
7. Send a confirmation message to the customer.

The system must not rely on customer-uploaded payment screenshots as proof of payment.

Possible payment statuses:

- Pending
- Paid
- Failed
- Cancelled
- Refunded

The system must prevent duplicate payment processing and duplicate order creation.

## STEP 12. ORDER CONFIRMATION

After successful payment, the customer receives a confirmation message.

Example:

"Your custom creation is officially in production!

Order number: #1042

Your product: Custom Slime Donut  
Total paid: 329 UAH

We will notify you when your order is ready for shipping."

The customer should also be able to open the My Orders section and view the order status.

---

# 5. CUSTOMIZATION LOGIC

## 5.1. Flexible Customization

The product configurator must be dynamic.

The administrator should be able to configure:

- Which customization steps are displayed.
- Which options are available for each product.
- Which options are mandatory.
- Which options are optional.
- Which options have additional costs.
- Which options are unavailable for certain products.
- Which options are available within specific budgets.

The system should not require code changes every time the administrator changes a product price or adds a new decoration.

## 5.2. Skip and Finish Functionality

Customers should not be forced to select every optional component.

Every optional step should include a Skip button.

The customer should also be able to return to previous steps.

A Finish button may be available during customization.

If the customer chooses to finish early, the system should automatically apply predefined default values to any required fields that have not been selected.

The customer must then review the complete configuration before checkout.

The system must not create an order with missing mandatory product parameters.

## 5.3. Save Configuration

If a customer exits the bot before completing the order, the system should save their current configuration as a draft.

When the customer returns, the bot should offer:

- Continue My Design
- Start a New Design

Drafts should not automatically become paid orders.

---

# 6. PRICE CALCULATION

The price must be calculated automatically.

Suggested pricing formula:

**Final Price = Base Product Price + Selected Additional Options + Packaging Cost + Personalization Cost**

Example:

| Component | Price |
|---|---:|
| Slime Donut base | 199 UAH |
| Special texture | 20 UAH |
| Additional decorations | 30 UAH |
| Gift packaging | 40 UAH |
| Personalized label | 20 UAH |
| **Total** | **309 UAH** |

These prices are illustrative and must be configurable by the administrator.

Requirements:

- Prices must be stored in the backend.
- The customer must see the current price throughout customization.
- Price calculations must be performed on the server.
- The final price must be recalculated before payment.
- The payment amount must match the confirmed order total.
- Shipping costs should be displayed separately unless explicitly included in the product price.

---

# 7. ADMINISTRATION SYSTEM

The administrator needs a convenient way to manage the business.

## 7.1. New Order Notifications

After successful payment, the administrator receives a Telegram notification.

Example:

**NEW PAID ORDER #1042**

Payment status: PAID  
Order status: Awaiting Production

Customer: [Customer Name]  
Phone: [Phone Number]  
Delivery: [Delivery Details]

Product: Slime Donut  
Texture: Glossy  
Color: Pink  
Scent: Strawberry  
Decorations: Sprinkles, hearts  
Packaging: Gift packaging  
Personalized name: Sweet Dream

Total paid: 329 UAH

## 7.2. Order Status Management

The administrator must be able to update order statuses.

Required statuses:

1. Awaiting Production
2. In Production
3. Ready for Shipping
4. Shipped
5. Completed
6. Cancelled

The customer should receive an automatic Telegram notification when the order status changes.

Example:

"Good news! Your custom product is ready for shipping."

## 7.3. Product Management

The administrator should be able to:

- Add new products.
- Edit existing products.
- Change product descriptions.
- Upload product images.
- Change base prices.
- Enable or disable products.
- Manage customization options.
- Manage additional prices.
- Configure product-specific options.

## 7.4. Order Management

The administrator should be able to:

- View all orders.
- Filter orders by status.
- Search by order number.
- View customer details.
- View product specifications.
- View payment status.
- Update order status.
- View order history.

## 7.5. Basic Analytics

The system should provide basic statistics:

- Total number of orders.
- Total revenue.
- Number of paid orders.
- Number of unpaid orders.
- Most popular products.
- Most popular colors.
- Most popular scents.
- Average order value.

Analytics may be implemented in the admin panel or as simple reports.

---

# 8. USER INTERFACE AND DESIGN REQUIREMENTS

The interface should feel playful, creative, modern, and visually attractive.

The design should appeal to children while remaining trustworthy and easy to use for adult purchasers.

Suggested visual direction:

- Bright pastel colors
- Rounded buttons
- Large product images
- Clear icons
- Friendly illustrations
- Simple navigation
- Minimal text
- Consistent visual style

The interface should be mobile-first.

All buttons must be easy to tap on a smartphone.

The customer should always understand:

- Which customization step they are on.
- What they have already selected.
- How much the product currently costs.
- What the next step is.
- How to go back or change a selection.

The interface should include a visible progress indicator, for example:

Step 4 of 8 — Choose Your Color.

The system should support Ukrainian-language text from launch.

The backend should be designed so that additional languages, such as English, can be added later.

---

# 9. DATABASE REQUIREMENTS

The database should store at least the following entities:

## 9.1. Customers

- Customer ID
- Telegram user ID
- First name
- Last name
- Phone number
- Created date

## 9.2. Products

- Product ID
- Product name
- Description
- Image URL
- Base price
- Active/inactive status
- Available budget categories

## 9.3. Customization Options

- Option ID
- Option name
- Option category
- Additional price
- Associated product IDs
- Required/optional status
- Active/inactive status
- Display order

## 9.4. Draft Configurations

- Draft ID
- Customer ID
- Selected product
- Selected customization options
- Current calculated price
- Last updated date

## 9.5. Orders

- Order ID
- Customer ID
- Product ID
- Selected customization options
- Final price
- Payment status
- Order status
- Customer information
- Delivery information
- Created date
- Updated date

## 9.6. Payments

- Payment ID
- Order ID
- Payment provider
- Provider transaction ID
- Amount
- Currency
- Payment status
- Payment timestamp

---

# 10. TECHNICAL REQUIREMENTS

The developer may propose the technology stack, but it must meet the following requirements.

## 10.1. Telegram Integration

- Use the official Telegram Bot API.
- Support inline keyboards and callback queries.
- Support Telegram Web Apps if a Mini App is implemented.
- Validate Telegram Mini App initialization data on the backend.
- Handle repeated button presses safely.
- Support user sessions and saved drafts.

## 10.2. Backend

The backend must:

- Provide secure API endpoints.
- Validate all customer inputs.
- Calculate prices server-side.
- Store orders and payments.
- Handle payment webhooks.
- Send Telegram notifications.
- Support future integrations.
- Log errors and important system events.

## 10.3. Database

Use a reliable relational database, preferably PostgreSQL.

The database must support backups and recovery.

## 10.4. Hosting

The application should be deployed to reliable cloud hosting.

The developer must provide:

- Production environment
- Database hosting
- SSL/HTTPS
- Environment variable configuration
- Automated backups
- Error logging
- Deployment documentation

## 10.5. Security

The system must:

- Protect customer personal information.
- Never store payment card details.
- Use secure payment provider integrations.
- Validate payment webhooks.
- Prevent unauthorized administrator access.
- Restrict admin functionality to authorized accounts.
- Validate all user inputs.
- Protect against duplicate orders and payment events.
- Avoid exposing internal API credentials.

The system should collect only the personal information required to process orders.

The business owner must be able to provide appropriate privacy information and obtain any required customer consent under applicable Ukrainian data protection requirements.

---

# 11. PAYMENT AND ORDER LOGIC

The following sequence must be implemented:

1. Customer creates a product.
2. Customer reviews the final configuration.
3. Customer confirms the product.
4. Customer provides contact and delivery information.
5. Backend creates an order with Pending Payment status.
6. Backend generates a payment session.
7. Customer completes payment.
8. Payment provider sends a verified webhook.
9. Backend verifies the transaction.
10. Order payment status changes to Paid.
11. Administrator receives a new order notification.
12. Customer receives payment confirmation.
13. Administrator manufactures the product.
14. Administrator updates the order status.
15. Customer receives status notifications.

**Important:** Manufacturing should begin only after the backend has verified successful payment.

If payment fails or expires, the order must remain unpaid and must not enter the production queue.

---

# 12. MVP SCOPE

The first version should focus on the essential functionality needed to start selling.

## Included in MVP

- Telegram Bot
- Welcome screen
- Product catalog
- Budget selection
- Product type selection
- Customization flow
- Texture selection
- Color selection
- Scent selection
- Decorations selection
- Packaging selection
- Dynamic price calculation
- Final order summary
- Editing previous selections
- Skip optional steps
- Save unfinished configurations
- Customer information collection
- Delivery information collection
- Online payment integration
- Automatic payment verification
- Administrator notifications
- Order status management
- Customer order confirmation
- Basic product management
- Basic order management

## Optional Phase 2 Features

The following features should be estimated separately:

- Telegram Mini App visual product configurator
- Real-time product preview
- Drag-and-drop decoration placement
- Product animation
- Advanced admin dashboard
- Inventory management
- Automated shipping provider integration
- Promo codes and discounts
- Referral program
- Loyalty system
- Gift certificates
- Multiple languages
- TikTok campaign tracking
- Customer reviews and photo submissions
- Integration with TikTok LIVE workflows

---

# 13. ACCEPTANCE CRITERIA

The project will be considered ready for launch when the following conditions are met.

1. A new customer can start the Telegram Bot.
2. The customer can select a budget.
3. The customer can select a product type.
4. The customer can complete all available customization steps.
5. The customer can skip optional steps.
6. The customer can return to previous steps.
7. The customer can change their selections.
8. The price updates correctly after every selection.
9. The system prevents the customer from exceeding the selected budget without confirmation.
10. The customer can review the complete product configuration.
11. The customer can provide contact and delivery details.
12. The customer can complete an online payment.
13. Payment confirmation is verified automatically.
14. A paid order appears in the administrator interface.
15. The administrator receives the complete product specification.
16. The administrator can update order statuses.
17. The customer receives order status notifications.
18. Unfinished configurations can be resumed.
19. The system prevents duplicate orders and duplicate payment processing.
20. The bot works correctly on current Telegram mobile applications.

The developer must test successful payments, failed payments, cancelled payments, expired payment sessions, repeated button presses, and interrupted customer sessions.

---

# 14. DELIVERABLES

The developer must provide:

1. Fully functional Telegram Bot.
2. Backend source code.
3. Database structure and migration files.
4. Admin interface or Admin Bot.
5. Payment integration.
6. Deployment to production hosting.
7. Basic technical documentation.
8. Instructions for managing products and prices.
9. Instructions for managing orders.
10. Access credentials and ownership transfer.
11. Source code repository.
12. Testing report.
13. Backup and recovery instructions.

All source code, project assets, and project-specific configurations must be handed over to the business owner.

Any third-party services, subscriptions, hosting fees, or payment provider fees must be listed separately.

---

# 15. DEVELOPMENT PHASES

The developer should estimate the project in separate phases.

**Phase 1 — Planning and Architecture**

- Confirm technical architecture.
- Design database structure.
- Define customization and pricing logic.
- Confirm payment provider.
- Prepare user flow.

**Phase 2 — Telegram Bot Development**

- Implement welcome screen.
- Implement product catalog.
- Implement customization flow.
- Implement budget filtering.
- Implement price calculation.
- Implement saved configurations.

**Phase 3 — Checkout and Payments**

- Implement customer information collection.
- Implement delivery information collection.
- Integrate payment provider.
- Implement payment verification.
- Implement order creation.

**Phase 4 — Administration**

- Implement order notifications.
- Implement order management.
- Implement product and option management.
- Implement order status updates.

**Phase 5 — Testing and Launch**

- Test all customer flows.
- Test payment scenarios.
- Test administrator workflows.
- Fix bugs.
- Deploy production version.
- Transfer documentation and source code.

**Phase 6 — Optional Visual Mini App**

- Design visual configurator.
- Implement product preview.
- Connect preview to customization data.
- Test on Telegram mobile clients.

The developer should provide a separate estimate for each phase, including development time, cost, third-party expenses, and maintenance requirements.

---

# 16. QUESTIONS FOR THE DEVELOPER

Before starting development, please provide answers to the following:

1. What technology stack do you recommend for this project and why?
2. Would you recommend a Telegram Bot only, or a Bot combined with a Telegram Mini App?
3. Can the customization and pricing system be managed through an admin panel without changing the source code?
4. How will the product preview be implemented if we decide to add the visual configurator?
5. Which Ukrainian payment provider do you recommend integrating?
6. Can payment confirmation be processed automatically through webhooks?
7. Can the system support adding new product types and customization options later?
8. What is the estimated development cost for the MVP?
9. What is the estimated development time?
10. What recurring hosting, maintenance, and third-party service costs should be expected?
11. What warranty and post-launch technical support do you provide?
12. Will the complete source code and all project assets be transferred to the business owner?

---

# 17. IMPORTANT BUSINESS AND PRODUCT CONSTRAINTS

The platform is designed for products marketed to children aged 4–8.

The application must not make unsupported claims that the products are edible, non-toxic, hypoallergenic, or completely safe.

Product descriptions, age recommendations, warnings, and other safety information must be supplied and approved by the business owner based on the actual materials and applicable requirements.

The system should allow the business owner to display product-specific warnings and usage instructions.

Only approved materials and decorations should be offered as customization options.

The customer interface should be designed primarily for an adult purchaser, even though the products are intended for children.

---

# 18. FINAL PROJECT VISION

The goal is to build more than a conventional Telegram shop.

The platform should become an interactive customization experience where customers feel that they are designing their own unique product.

The customer should be able to create a product according to their personal preferences and budget, complete payment, and receive a physical product manufactured specifically for their order.

The initial system must be simple, reliable, and easy to manage by one business owner.

At the same time, the architecture should support future expansion into a larger brand ecosystem, including a visual product configurator, TikTok marketing, live product creation, new product categories, and additional sales channels.

**The main priority is to launch a working MVP quickly, validate customer demand, and expand the platform based on real sales and customer feedback.**