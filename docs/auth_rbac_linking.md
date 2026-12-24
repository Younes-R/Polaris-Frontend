# Data fetching Updates

after activating auth/RBAC on the backend, some changes occured on how to fetch the frontend data:

- `/my-requests` fetches its data from `GET /assignment-requests/me`

# Frontend pages/actions and Roles that can access it

there are two roles for users: ADMIN and LAB_MEMBER

| Page/action                                                                                                              | Role               | Key Notes |
| :----------------------------------------------------------------------------------------------------------------------- | :----------------- | :-------- |
| `/catalog`                                                                                                               | ADMIN, LAB_MEMEBER |           |
| create an assignment request (action button on `/catalog`)                                                               | ADMIN, LAB_MEMEBER |           |
| `/my-requests`                                                                                                           | ADMIN, LAB_MEMEBER |           |
| `/requests`                                                                                                              | ADMIN              |           |
| actions of reviewing requests on `/requests`                                                                             | ADMIN              |           |
| `/inventory`                                                                                                             | ADMIN              |           |
| all actions on `/inventory` (add new resource,log a resrouce event "breakdown, reapir...etc",register return of an item) | ADMIN              |           |
| `/acquisitions`                                                                                                          | ADMIN              |           |
| all actions on `/acquisitions`                                                                                           | ADMIN              |           |
